import { useAPI } from "@agentuity/react";
import { useCallback, useId, useState } from "react";
import "./App.css";

interface Session {
	id: string;
	repo: string;
	prompt?: string;
	status: "creating" | "running" | "stopped" | "error";
	url?: string;
	ready?: boolean;
	createdAt: string;
	error?: string;
}

type SessionStatus = Session["status"];

const STATUS_COLORS: Record<
	SessionStatus,
	{ bg: string; text: string; dot: string }
> = {
	creating: {
		bg: "bg-yellow-900/50",
		text: "text-yellow-400",
		dot: "bg-yellow-400",
	},
	running: {
		bg: "bg-green-900/50",
		text: "text-green-400",
		dot: "bg-green-400",
	},
	stopped: { bg: "bg-gray-700/50", text: "text-gray-400", dot: "bg-gray-400" },
	error: { bg: "bg-red-900/50", text: "text-red-400", dot: "bg-red-400" },
};

function formatRelativeTime(dateString: string): string {
	const date = new Date(dateString);
	const now = new Date();
	const diffMs = now.getTime() - date.getTime();
	const diffSec = Math.floor(diffMs / 1000);
	const diffMin = Math.floor(diffSec / 60);
	const diffHour = Math.floor(diffMin / 60);
	const diffDay = Math.floor(diffHour / 24);

	if (diffSec < 60) return "just now";
	if (diffMin < 60) return `${diffMin} min ago`;
	if (diffHour < 24) return `${diffHour} hour${diffHour > 1 ? "s" : ""} ago`;
	return `${diffDay} day${diffDay > 1 ? "s" : ""} ago`;
}

function StatusBadge({ status }: { status: SessionStatus }) {
	const colors = STATUS_COLORS[status];
	return (
		<span
			className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium ${colors.bg} ${colors.text}`}
		>
			<span
				className={`w-1.5 h-1.5 rounded-full ${colors.dot} ${status === "creating" ? "animate-pulse" : ""}`}
			/>
			{status.toUpperCase()}
		</span>
	);
}

function CopyButton({ text, label }: { text: string; label?: string }) {
	const [copied, setCopied] = useState(false);

	const handleCopy = useCallback(async () => {
		await navigator.clipboard.writeText(text);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	}, [text]);

	return (
		<button
			type="button"
			onClick={handleCopy}
			className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white rounded transition-colors"
		>
			{copied ? (
				<>
					<svg
						className="w-3 h-3"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						aria-hidden="true"
					>
						<path
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth={2}
							d="M5 13l4 4L19 7"
						/>
					</svg>
					Copied!
				</>
			) : (
				<>
					<svg
						className="w-3 h-3"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						aria-hidden="true"
					>
						<path
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth={2}
							d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
						/>
					</svg>
					{label || "Copy"}
				</>
			)}
		</button>
	);
}

function ErrorBanner({
	message,
	onDismiss,
}: {
	message: string;
	onDismiss: () => void;
}) {
	return (
		<div className="bg-red-900/50 border border-red-700 rounded-lg p-4 flex items-center justify-between gap-4">
			<div className="flex items-center gap-2 text-red-300">
				<svg
					className="w-5 h-5 shrink-0"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={2}
						d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
					/>
				</svg>
				<span className="text-sm">{message}</span>
			</div>
			<button
				type="button"
				onClick={onDismiss}
				className="text-red-400 hover:text-red-200 transition-colors p-1"
				aria-label="Dismiss error"
			>
				<svg
					className="w-4 h-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={2}
						d="M6 18L18 6M6 6l12 12"
					/>
				</svg>
			</button>
		</div>
	);
}

function SessionCard({
	session,
	onDelete,
	isDeleting,
}: {
	session: Session;
	onDelete: (id: string) => void;
	isDeleting: boolean;
}) {
	const attachCommand = session.url ? `opencode attach ${session.url}` : "";

	return (
		<div className="bg-gray-950 border border-gray-800 rounded-lg p-4 flex flex-col gap-3">
			{/* Header row */}
			<div className="flex items-center justify-between gap-4">
				<div className="flex items-center gap-3 min-w-0">
					<span className="text-cyan-400 text-lg">●</span>
					<span className="text-white font-medium truncate">
						{session.repo}
					</span>
				</div>
				<div className="flex items-center gap-2 shrink-0">
					<StatusBadge status={session.status} />
					{session.url &&
						(session.ready !== false ? (
							<a
								href={session.url}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-1 px-3 py-1 text-xs bg-cyan-600 hover:bg-cyan-500 text-white rounded transition-colors font-medium"
							>
								Open Web UI
								<svg
									className="w-3 h-3"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
									aria-hidden="true"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
									/>
								</svg>
							</a>
						) : (
							<span className="inline-flex items-center gap-1 px-3 py-1 text-xs bg-gray-700 text-gray-400 rounded font-medium cursor-not-allowed">
								<svg
									className="w-3 h-3 animate-spin"
									fill="none"
									viewBox="0 0 24 24"
									aria-hidden="true"
								>
									<circle
										className="opacity-25"
										cx="12"
										cy="12"
										r="10"
										stroke="currentColor"
										strokeWidth="4"
									/>
									<path
										className="opacity-75"
										fill="currentColor"
										d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
									/>
								</svg>
								Starting...
							</span>
						))}
				</div>
			</div>

			{/* Info row */}
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
				<span>Created: {formatRelativeTime(session.createdAt)}</span>
				{session.url && (
					<span className="truncate">
						URL: <span className="text-gray-300">{session.url}</span>
					</span>
				)}
			</div>

			{/* Prompt if present */}
			{session.prompt && (
				<div className="text-xs text-gray-500 bg-gray-900 rounded px-3 py-2 border border-gray-800">
					<span className="text-gray-400">Prompt:</span> {session.prompt}
				</div>
			)}

			{/* Error if present */}
			{session.error && (
				<div className="text-xs text-red-400 bg-red-900/20 rounded px-3 py-2 border border-red-800">
					<span className="font-medium">Error:</span> {session.error}
				</div>
			)}

			{/* Attach command row */}
			{session.url && (
				<div className="flex items-center gap-2 bg-gray-900 rounded px-3 py-2 border border-gray-800">
					<span className="text-xs text-gray-400 shrink-0">Attach:</span>
					<code className="text-xs text-cyan-300 font-mono truncate flex-1">
						{attachCommand}
					</code>
					<CopyButton text={attachCommand} />
				</div>
			)}

			{/* Actions row */}
			<div className="flex items-center justify-end gap-2 pt-1 border-t border-gray-800">
				<button
					type="button"
					onClick={() => onDelete(session.id)}
					disabled={isDeleting}
					className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-red-900/50 hover:bg-red-800 text-red-300 hover:text-white rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
				>
					{isDeleting ? (
						<>
							<svg
								className="w-3 h-3 animate-spin"
								fill="none"
								viewBox="0 0 24 24"
								aria-hidden="true"
							>
								<circle
									className="opacity-25"
									cx="12"
									cy="12"
									r="10"
									stroke="currentColor"
									strokeWidth="4"
								/>
								<path
									className="opacity-75"
									fill="currentColor"
									d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
								/>
							</svg>
							Deleting...
						</>
					) : (
						<>
							<svg
								className="w-3 h-3"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								aria-hidden="true"
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
								/>
							</svg>
							Delete
						</>
					)}
				</button>
			</div>
		</div>
	);
}

export function App() {
	// Generate unique IDs for form elements
	const repoId = useId();
	const tokenId = useId();
	const promptId = useId();

	// Form state
	const [repo, setRepo] = useState("");
	const [githubToken, setGithubToken] = useState("");
	const [prompt, setPrompt] = useState("");

	// Error state
	const [dismissedError, setDismissedError] = useState<string | null>(null);

	// Delete tracking
	const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

	// GET /api/sessions - fetch sessions with 3 second polling
	const {
		data: sessionsData,
		isLoading: isLoadingSessions,
		error: sessionsError,
		refetch: refetchSessions,
	} = useAPI({
		route: "GET /api/sessions",
		refetchInterval: 3000,
	});

	const sessions = (sessionsData?.sessions ?? []) as Session[];

	// POST /api/sessions - create session
	const {
		invoke: createSessionAPI,
		isLoading: isCreating,
		error: createError,
	} = useAPI("POST /api/sessions");

	// Compute current error
	const currentError = sessionsError || createError;
	const showError = currentError && currentError.message !== dismissedError;

	const handleDismissError = useCallback(() => {
		if (currentError) {
			setDismissedError(currentError.message);
		}
	}, [currentError]);

	const handleCreateSession = useCallback(async () => {
		if (!repo.trim()) return;

		try {
			await createSessionAPI({
				repo: repo.trim(),
				githubToken: githubToken.trim() || "",
				prompt: prompt.trim() || undefined,
			});

			// Clear form and refresh
			setRepo("");
			setPrompt("");
			// Keep githubToken for convenience within same session
			await refetchSessions();
		} catch {
			// Error is captured in createError state
		}
	}, [repo, githubToken, prompt, createSessionAPI, refetchSessions]);

	const handleDeleteSession = useCallback(
		async (id: string) => {
			setDeletingIds((prev) => new Set(prev).add(id));
			try {
				await fetch(`/api/sessions/${id}`, { method: "DELETE" });
				await refetchSessions();
			} finally {
				setDeletingIds((prev) => {
					const next = new Set(prev);
					next.delete(id);
					return next;
				});
			}
		},
		[refetchSessions],
	);

	return (
		<div className="text-white flex font-sans justify-center min-h-screen bg-black">
			<div className="flex flex-col gap-6 max-w-4xl p-8 w-full">
				{/* Header */}
				<div className="items-center flex flex-col gap-2 justify-center mb-4 relative text-center">
					<svg
						aria-hidden="true"
						className="h-auto mb-4 w-12"
						fill="none"
						height="191"
						viewBox="0 0 220 191"
						width="220"
						xmlns="http://www.w3.org/2000/svg"
					>
						<path
							clipRule="evenodd"
							d="M220 191H0L31.427 136.5H0L8 122.5H180.5L220 191ZM47.5879 136.5L24.2339 177H195.766L172.412 136.5H47.5879Z"
							fill="var(--color-cyan-500)"
							fillRule="evenodd"
						/>
						<path
							clipRule="evenodd"
							d="M110 0L157.448 82.5H189L197 96.5H54.5L110 0ZM78.7021 82.5L110 28.0811L141.298 82.5H78.7021Z"
							fill="var(--color-cyan-500)"
							fillRule="evenodd"
						/>
					</svg>

					<h1 className="text-4xl font-thin">OpenCode Runner</h1>

					<p className="text-gray-400 text-lg">
						Spin up OpenCode sessions in isolated sandboxes
					</p>
				</div>

				{/* Error Banner */}
				{showError && currentError && (
					<ErrorBanner
						message={currentError.message}
						onDismiss={handleDismissError}
					/>
				)}

				{/* Create Session Form */}
				<div className="bg-black border border-gray-800 rounded-lg p-6 shadow-2xl flex flex-col gap-4">
					<h2 className="text-xl font-medium text-white">Create New Session</h2>

					<div className="grid gap-4">
						{/* Repo input */}
						<div className="flex flex-col gap-1.5">
							<label htmlFor={repoId} className="text-sm text-gray-400">
								GitHub Repo <span className="text-red-400">*</span>
							</label>
							<input
								id={repoId}
								type="text"
								value={repo}
								onChange={(e) => setRepo(e.target.value)}
								placeholder="owner/repo"
								disabled={isCreating}
								className="bg-gray-950 border border-gray-800 rounded-md text-white py-2.5 px-3 text-sm placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent disabled:opacity-50"
							/>
						</div>

						{/* GitHub Token input */}
						<div className="flex flex-col gap-1.5">
							<label htmlFor={tokenId} className="text-sm text-gray-400">
								GitHub Token{" "}
								<span className="text-gray-600">
									(optional, for private repos)
								</span>
							</label>
							<input
								id={tokenId}
								type="password"
								value={githubToken}
								onChange={(e) => setGithubToken(e.target.value)}
								placeholder="ghp_xxxxxxxxxxxx"
								disabled={isCreating}
								className="bg-gray-950 border border-gray-800 rounded-md text-white py-2.5 px-3 text-sm placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent disabled:opacity-50 font-mono"
							/>
						</div>

						{/* Prompt textarea */}
						<div className="flex flex-col gap-1.5">
							<label htmlFor={promptId} className="text-sm text-gray-400">
								Prompt <span className="text-gray-600">(optional)</span>
							</label>
							<textarea
								id={promptId}
								value={prompt}
								onChange={(e) => setPrompt(e.target.value)}
								placeholder="Enter your task or instructions for OpenCode..."
								disabled={isCreating}
								rows={3}
								className="bg-gray-950 border border-gray-800 rounded-md text-white py-2.5 px-3 text-sm placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent disabled:opacity-50 resize-y min-h-[80px]"
							/>
						</div>
					</div>

					{/* Submit button */}
					<div className="flex justify-end pt-2">
						<div className="relative group">
							<div className="absolute inset-0 bg-gradient-to-r from-cyan-700 via-blue-500 to-purple-600 rounded-lg blur-xl opacity-75 group-hover:blur-2xl group-hover:opacity-100 transition-all duration-700" />
							<div className="absolute inset-0 bg-cyan-500/50 rounded-lg blur-3xl opacity-50" />
							<button
								type="button"
								onClick={handleCreateSession}
								disabled={isCreating || !repo.trim()}
								className="relative font-semibold text-white px-6 py-2.5 bg-gray-950 rounded-lg shadow-2xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
							>
								{isCreating ? (
									<>
										<svg
											className="w-4 h-4 animate-spin"
											fill="none"
											viewBox="0 0 24 24"
											aria-hidden="true"
										>
											<circle
												className="opacity-25"
												cx="12"
												cy="12"
												r="10"
												stroke="currentColor"
												strokeWidth="4"
											/>
											<path
												className="opacity-75"
												fill="currentColor"
												d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
											/>
										</svg>
										Creating...
									</>
								) : (
									<>
										<svg
											className="w-4 h-4"
											fill="none"
											viewBox="0 0 24 24"
											stroke="currentColor"
											aria-hidden="true"
										>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M12 4v16m8-8H4"
											/>
										</svg>
										Create Session
									</>
								)}
							</button>
						</div>
					</div>
				</div>

				{/* Sessions List */}
				<div className="bg-black border border-gray-800 rounded-lg p-6 flex flex-col gap-4">
					<div className="flex items-center justify-between">
						<h2 className="text-xl font-medium text-white">Active Sessions</h2>
						{isLoadingSessions && (
							<span className="text-xs text-gray-500 flex items-center gap-1">
								<svg
									className="w-3 h-3 animate-spin"
									fill="none"
									viewBox="0 0 24 24"
									aria-hidden="true"
								>
									<circle
										className="opacity-25"
										cx="12"
										cy="12"
										r="10"
										stroke="currentColor"
										strokeWidth="4"
									/>
									<path
										className="opacity-75"
										fill="currentColor"
										d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
									/>
								</svg>
								Refreshing...
							</span>
						)}
					</div>

					{sessions.length === 0 ? (
						<div className="bg-gray-950 border border-gray-800 rounded-lg p-8 text-center">
							<div className="text-gray-500 mb-2">
								<svg
									className="w-12 h-12 mx-auto mb-3 opacity-50"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
									aria-hidden="true"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={1}
										d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
									/>
								</svg>
							</div>
							<p className="text-gray-400 text-sm">No active sessions</p>
							<p className="text-gray-600 text-xs mt-1">
								Create a new session to get started
							</p>
						</div>
					) : (
						<div className="flex flex-col gap-3">
							{sessions.map((session) => (
								<SessionCard
									key={session.id}
									session={session}
									onDelete={handleDeleteSession}
									isDeleting={deletingIds.has(session.id)}
								/>
							))}
						</div>
					)}
				</div>

				{/* Footer */}
				<div className="text-center text-xs text-gray-600 py-4">
					Sessions auto-refresh every 3 seconds
				</div>
			</div>
		</div>
	);
}
