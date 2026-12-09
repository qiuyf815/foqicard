CREATE TABLE `prayer_admin_sessions` (
	`tokenHash` varchar(64) NOT NULL,
	`credentialFingerprint` varchar(64) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `prayer_admin_sessions_tokenHash` PRIMARY KEY(`tokenHash`)
);
--> statement-breakpoint
CREATE INDEX `prayer_admin_session_expires_idx` ON `prayer_admin_sessions` (`expiresAt`);