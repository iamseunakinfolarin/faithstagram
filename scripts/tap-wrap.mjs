// Turns a pgTAP test file into one SQL batch that returns every TAP line as a
// single result set and still rolls back. Use it to run the tests against a
// hosted database through an SQL console that only shows the last result.
// Normal runs use `supabase test db`.
//   node scripts/tap-wrap.mjs supabase/tests/database/02_permissions.test.sql
import { readFileSync } from "node:fs";

const ASSERTIONS =
  /^select (plan|ok|is|isnt|results_eq|throws_ok|lives_ok|is_empty|isnt_empty|tables_are|has_table|policies_are)\(/;

const sql = readFileSync(process.argv[2], "utf8");
const tail = /select \* from finish\(\);\s*rollback;\s*$/;
if (!tail.test(sql)) throw new Error("Test file must end with: select * from finish(); rollback;");

const body = sql
  .replace(tail, "")
  .split("\n")
  .map((line) => (ASSERTIONS.test(line) ? `insert into tap_out (line) ${line}` : line))
  .join("\n")
  .replace(
    /(create extension if not exists pgtap with schema extensions;)/,
    `$1
create temp table tap_out (id serial primary key, line text);
grant all on tap_out to public;
grant all on sequence tap_out_id_seq to public;`,
  );

process.stdout.write(`${body}
reset role;
insert into tap_out (line) select * from finish();
select (select count(*) from tap_out where line like 'not ok%') as failed,
       (select count(*) from tap_out where line ~ '^(not )?ok ') as ran,
       string_agg(line, E'\\n' order by id) as tap
from tap_out;
rollback;
`);
