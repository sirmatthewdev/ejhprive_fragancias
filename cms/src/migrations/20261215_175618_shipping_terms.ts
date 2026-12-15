import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "shipping" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"carrier" varchar DEFAULT 'Shalom' NOT NULL,
  	"cost_min" numeric DEFAULT 10 NOT NULL,
  	"cost_max" numeric DEFAULT 25 NOT NULL,
  	"free_over" numeric DEFAULT 300 NOT NULL,
  	"prep_min" numeric DEFAULT 24 NOT NULL,
  	"prep_max" numeric DEFAULT 48 NOT NULL,
  	"transit_min" numeric DEFAULT 2 NOT NULL,
  	"transit_max" numeric DEFAULT 3 NOT NULL,
  	"return_days" numeric DEFAULT 7 NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "shipping" CASCADE;`)
}
