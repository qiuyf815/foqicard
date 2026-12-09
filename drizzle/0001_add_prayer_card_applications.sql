CREATE TABLE `prayer_card_applications` (
	`id` varchar(36) NOT NULL,
	`applicationNo` varchar(40) NOT NULL,
	`cardId` varchar(40) NOT NULL,
	`cardTitle` varchar(180) NOT NULL,
	`prayerContent` text NOT NULL,
	`applicantName` varchar(100) NOT NULL,
	`applicantContact` varchar(160),
	`recipientType` enum('self','other') NOT NULL,
	`recipientName` varchar(120) NOT NULL,
	`lunarBirthday` varchar(80),
	`examName` varchar(160),
	`note` text,
	`practiceOptionId` varchar(60),
	`practiceText` text NOT NULL,
	`practiceDays` int,
	`dailyRecitations` int,
	`dedicationMode` enum('self','officiant'),
	`dedicationText` text NOT NULL,
	`status` enum('pending','processing','completed','cancelled') NOT NULL DEFAULT 'pending',
	`consentVersion` varchar(40) NOT NULL,
	`consentAcceptedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `prayer_card_applications_id` PRIMARY KEY(`id`),
	CONSTRAINT `prayer_card_applications_applicationNo_unique` UNIQUE(`applicationNo`)
);
--> statement-breakpoint
CREATE INDEX `prayer_apps_created_idx` ON `prayer_card_applications` (`createdAt`);--> statement-breakpoint
CREATE INDEX `prayer_apps_card_status_idx` ON `prayer_card_applications` (`cardId`,`status`);