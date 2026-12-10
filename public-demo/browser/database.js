function openBrowserStorage(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("demo");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function loadSnapshot(storage) {
  return new Promise((resolve, reject) => {
    const request = storage.transaction("demo").objectStore("demo").get("snapshot");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveSnapshot(storage, snapshot) {
  return new Promise((resolve, reject) => {
    const transaction = storage.transaction("demo", "readwrite");
    transaction.objectStore("demo").put(snapshot, "snapshot");
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
}

function openBrowserDatabase(SQL, snapshot) {
  const database = new SQL.Database(snapshot);
  try {
    database.run("PRAGMA foreign_keys = ON");
    const version = database.exec("PRAGMA user_version")[0].values[0][0];
    for (const [index, migration] of migrations.entries()) {
      if (index >= version) database.run(migration);
    }
    database.run(`PRAGMA user_version = ${migrations.length}`);
    database.run("CREATE TABLE IF NOT EXISTS browser_files (key TEXT PRIMARY KEY, content BLOB NOT NULL)");
    const cleanupApplied = database.exec("SELECT 1 FROM sqlite_master WHERE name = 'browser_removed_fixture_pdfs'");
    if (!cleanupApplied.length) {
      database.run(`BEGIN;
        CREATE TEMP TABLE old_fixture_keys AS
          SELECT f.object_key FROM file_versions f JOIN browser_files b ON b.key = f.object_key
          WHERE f.content_type = 'application/pdf'
            AND (f.original_name GLOB 'Учебный-файл-[0-9].pdf'
              OR f.original_name GLOB 'Исправленный-учебный-файл-[0-9].pdf')
            AND instr(b.content, CAST('Onboarding demonstration - document ' AS BLOB)) > 0;
        DELETE FROM browser_files WHERE key IN (SELECT object_key FROM old_fixture_keys);
        DELETE FROM file_versions WHERE object_key IN (SELECT object_key FROM old_fixture_keys);
        DROP TABLE old_fixture_keys;
        CREATE TABLE browser_removed_fixture_pdfs (applied INTEGER);
        COMMIT;`);
      database.needsSave = true;
    }
    if (version < migrations.length) database.needsSave = true;
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

function browserBindings(database) {
  let dirty = Boolean(database.needsSave);

  function prepare(sql, params = []) {
    const query = one => {
      const statement = database.prepare(sql);
      try {
        statement.bind(params);
        const results = [];
        while (statement.step()) {
          results.push(statement.getAsObject());
          if (one) break;
        }
        if (/^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql)) dirty = true;
        return results;
      } finally {
        statement.free();
      }
    };
    return {
      bind: (...values) => prepare(sql, values),
      first: () => query(true)[0] ?? null,
      all: () => ({ results: query(false) }),
      run() {
        database.run(sql, params);
        dirty = true;
        return { meta: { changes: database.getRowsModified() } };
      },
    };
  }

  const DB = {
    prepare,
    batch(statements) {
      database.run("BEGIN");
      try {
        const result = statements.map(statement => statement.run());
        database.run("COMMIT");
        return result;
      } catch (error) {
        database.run("ROLLBACK");
        throw error;
      }
    },
  };
  const FILES = {
    put: (key, bytes) => prepare("INSERT INTO browser_files VALUES (?, ?)")
      .bind(key, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).run(),
    get(key) {
      const file = prepare("SELECT content FROM browser_files WHERE key = ?").bind(key).first();
      return file ? { body: file.content, size: file.content.byteLength } : null;
    },
    delete: key => prepare("DELETE FROM browser_files WHERE key = ?").bind(key).run(),
  };
  return { env: { DB, FILES }, changed: () => dirty };
}
