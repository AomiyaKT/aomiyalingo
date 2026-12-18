import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
export function database(filename = ':memory:') {
  const sqlite = new DatabaseSync(filename);
  const migrations = readdirSync('drizzle')
    .filter((n) => n.endsWith('.sql'))
    .sort();
  const applied = sqlite.prepare('PRAGMA user_version').get().user_version;
  for (let i = applied; i < migrations.length; i++) {
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(readFileSync('drizzle/' + migrations[i], 'utf8'));
      sqlite.exec('PRAGMA user_version=' + (i + 1));
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  function prepare(sql) {
    let values = [];
    return {
      bind(...args) {
        values = args;
        return this;
      },
      async first() {
        return sqlite.prepare(sql).get(...values) || null;
      },
      async all() {
        return { results: sqlite.prepare(sql).all(...values) };
      },
      async run() {
        return { success: true, meta: sqlite.prepare(sql).run(...values) };
      },
    };
  }
  return {
    prepare,
    async batch(items) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const item of items) results.push(await item.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
