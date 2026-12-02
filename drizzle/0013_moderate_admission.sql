ALTER TABLE `racers` ADD `removed_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DROP INDEX `race_label`;--> statement-breakpoint
CREATE UNIQUE INDEX `race_label` ON `racers` (`race_id`,`label`) WHERE "racers"."removed_at" = 0;--> statement-breakpoint
ALTER TABLE `classrooms` ADD `join_locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `races` ADD `join_locked` integer DEFAULT 0 NOT NULL;