CREATE TABLE `admission_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`room_id` text NOT NULL,
	`label` text NOT NULL,
	`proof` text NOT NULL,
	`participant_id` text,
	`prior_hash` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`station` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admission_requests_proof_unique` ON `admission_requests` (`proof`);--> statement-breakpoint
CREATE INDEX `admissions_room` ON `admission_requests` (`mode`,`room_id`,`status`,`created`);--> statement-breakpoint
CREATE TABLE `attendance_rosters` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`labels` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `classrooms` ADD `roster` text;--> statement-breakpoint
ALTER TABLE `racers` ADD `removed_station` integer;--> statement-breakpoint
ALTER TABLE `racers` ADD `removed_elapsed` integer;--> statement-breakpoint
ALTER TABLE `races` ADD `roster` text;