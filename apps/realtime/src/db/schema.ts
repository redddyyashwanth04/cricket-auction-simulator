import {
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const auctionRooms = pgTable(
  "auction_rooms",
  {
    id: uuid("id").primaryKey(),
    code: text("code").notNull(),
    state: jsonb("state").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("auction_rooms_code_idx").on(table.code)],
);
