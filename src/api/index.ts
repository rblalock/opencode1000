/**
 * Session management API for OpenCode Runner.
 * Handles sandbox creation, session persistence, and lifecycle management.
 * 
 * NOTE: Routes are defined directly here (not in sessions.ts) as a workaround
 * for an SDK bug where route type generation doesn't include the mount path prefix.
 * See: https://github.com/agentuity/sdk/issues/XXX (file ticket)
 */

import { createRouter, validator } from '@agentuity/runtime';
import { z } from 'zod';

// KV namespace for session storage
const SESSIONS_NAMESPACE = 'opencode-sessions';

// OpenCode server port
const OPENCODE_PORT = 4096;

// Session schema for validation and typing (exported for route registry generation)
export const SessionSchema = z.object({
	id: z.string(),
	repo: z.string(),
	prompt: z.string().optional(),
	status: z.enum(['creating', 'running', 'stopped', 'error']),
	url: z.string().optional(),
	ready: z.boolean().default(false),
	createdAt: z.string(),
	error: z.string().optional(),
});

export type Session = z.infer<typeof SessionSchema>;

// Input schemas for routes (exported for route registry generation)
export const CreateSessionInput = z.object({
	repo: z.string().describe('GitHub repository in owner/name format'),
	githubToken: z.string().describe('GitHub personal access token for cloning'),
	prompt: z.string().optional().describe('Initial prompt to send after server starts'),
});

// Output schemas (exported for route registry generation)
export const SessionOutput = SessionSchema;
export const SessionListOutput = z.object({
	sessions: z.array(SessionSchema),
});
export const DeleteSessionOutput = z.object({
	success: z.boolean(),
	id: z.string(),
});

const api = createRouter();

/**
 * Create a new OpenCode session with a sandbox
 * POST /api/sessions
 */
api.post(
	'/sessions',
	validator({ input: CreateSessionInput, output: SessionOutput }),
	async (c) => {
		const { repo, githubToken, prompt } = c.req.valid('json');

		// Create initial session record
		const session: Session = {
			id: '', // Will be set after sandbox creation
			repo,
			prompt,
			status: 'creating',
			ready: false,
			createdAt: new Date().toISOString(),
		};

		try {
			// Create sandbox with opencode:latest runtime
			const sandbox = await c.var.sandbox.create({
				runtime: 'opencode:latest',
				network: { enabled: true, port: OPENCODE_PORT },
				resources: { memory: '2Gi', cpu: '2000m' },
				timeout: { idle: '2h' },
				env: {
					GITHUB_TOKEN: githubToken,
				},
				dependencies: ['git', 'gh'],
			});

			session.id = sandbox.id;

			// Get the repo folder name (e.g., "owner/repo-name" -> "repo-name")
			const repoFolder = repo.split('/').pop() || repo;

			// Clone repo and start opencode server in one execution
			// Run gh auth setup-git to configure git to use gh for authentication (enables git push)
			const setupExecution = await sandbox.execute({
				command: [
					'bash',
					'-c',
					`gh auth setup-git && gh repo clone ${repo} && cd /home/agentuity/${repoFolder} && nohup opencode serve --port ${OPENCODE_PORT} > /tmp/opencode.log 2>&1 &`,
				],
			});

			if (setupExecution.exitCode !== undefined && setupExecution.exitCode !== 0) {
				session.status = 'error';
				session.error = `Failed to setup session (exit code: ${setupExecution.exitCode})`;
				await c.var.kv.set(SESSIONS_NAMESPACE, `session:${session.id}`, session);
				return c.json(session, 500);
			}

			// Get the sandbox info to retrieve the public URL
			const sandboxInfo = await c.var.sandbox.get(sandbox.id);
			session.url = sandboxInfo.url;
			session.status = 'running';

			// Store session in KV
			await c.var.kv.set(SESSIONS_NAMESPACE, `session:${session.id}`, session);

			// Wait for directory to exist and server to be ready (up to 30 seconds)
			try {
				await sandbox.execute({
					command: [
						'bash',
						'-c',
						`for i in {1..30}; do [ -d "/home/agentuity/${repoFolder}" ] && curl -s http://localhost:${OPENCODE_PORT} > /dev/null && break; sleep 1; done`,
					],
				});

				// Server is ready, update session
				session.ready = true;
				await c.var.kv.set(SESSIONS_NAMESPACE, `session:${session.id}`, session);
			} catch (readyError) {
				// Log but don't fail - the session is still running
				c.var.logger.warn('Failed to confirm server readiness', { error: readyError });
			}

			// If a prompt was provided, send it via opencode run
			if (prompt) {
				try {
					// Use opencode run with --attach to send the prompt to the running server
					await sandbox.execute({
						command: [
							'bash',
							'-c',
							`cd /home/agentuity/${repoFolder} && opencode run "${prompt.replace(/"/g, '\\"')}" --attach http://localhost:${OPENCODE_PORT} --model opencode/grok-code`,
						],
					});
				} catch (promptError) {
					// Log but don't fail - the session is still running
					c.var.logger.warn('Failed to send initial prompt', { error: promptError });
				}
			}

			return c.json(session, 201);
		} catch (error) {
			session.status = 'error';
			session.error = error instanceof Error ? error.message : 'Unknown error creating session';

			// Store failed session if we have an ID
			if (session.id) {
				await c.var.kv.set(SESSIONS_NAMESPACE, `session:${session.id}`, session);
			}

			return c.json(session, 500);
		}
	}
);

/**
 * List all sessions
 * GET /api/sessions
 */
api.get('/sessions', validator({ output: SessionListOutput }), async (c) => {
	try {
		// Get all keys in the sessions namespace
		const keys = await c.var.kv.getKeys(SESSIONS_NAMESPACE);
		const sessions: Session[] = [];

		for (const key of keys) {
			if (key.startsWith('session:')) {
				const result = await c.var.kv.get<Session>(SESSIONS_NAMESPACE, key);
				if (result.exists) {
					sessions.push(result.data);
				}
			}
		}

		// Sort by creation date, newest first
		sessions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

		return c.json({ sessions });
	} catch (error) {
		c.var.logger.error('Failed to list sessions', { error });
		return c.json({ sessions: [] });
	}
});

/**
 * Get a specific session by ID
 * GET /api/sessions/:id
 */
api.get('/sessions/:id', async (c) => {
	const id = c.req.param('id');

	if (!id) {
		return c.json({ error: 'Session ID is required' }, 400);
	}

	const result = await c.var.kv.get<Session>(SESSIONS_NAMESPACE, `session:${id}`);

	if (!result.exists) {
		return c.json({ error: 'Session not found' }, 404);
	}

	const session = result.data;

	// Optionally refresh sandbox status
	try {
		const sandboxInfo = await c.var.sandbox.get(id);
		// Update URL if it changed
		if (sandboxInfo.url && sandboxInfo.url !== session.url) {
			session.url = sandboxInfo.url;
			await c.var.kv.set(SESSIONS_NAMESPACE, `session:${id}`, session);
		}
	} catch {
		// Sandbox might not exist anymore
		if (session.status === 'running') {
			session.status = 'stopped';
			await c.var.kv.set(SESSIONS_NAMESPACE, `session:${id}`, session);
		}
	}

	return c.json(session);
});

/**
 * Delete a session and its sandbox
 * DELETE /api/sessions/:id
 */
api.delete('/sessions/:id', async (c) => {
	const id = c.req.param('id');

	if (!id) {
		return c.json({ error: 'Session ID is required' }, 400);
	}

	const result = await c.var.kv.get<Session>(SESSIONS_NAMESPACE, `session:${id}`);

	if (!result.exists) {
		return c.json({ error: 'Session not found' }, 404);
	}

	try {
		// Try to destroy the sandbox
		await c.var.sandbox.destroy(id);
	} catch (error) {
		// Log but continue - sandbox might already be gone
		c.var.logger.warn('Failed to destroy sandbox', { id, error });
	}

	// Delete session from KV
	await c.var.kv.delete(SESSIONS_NAMESPACE, `session:${id}`);

	return c.json({ success: true, id });
});

export default api;
