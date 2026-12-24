import sql from "mssql";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const portValue = process.env.SQL_PORT?.trim();
const port = portValue ? Number(portValue) : undefined;
const instanceName = process.env.SQL_INSTANCE?.trim();

if (portValue && (!Number.isInteger(port) || port < 1 || port > 65535)) {
  throw new Error("SQL_PORT must be a valid TCP port number");
}
if (port && instanceName) throw new Error("Set either SQL_PORT or SQL_INSTANCE, not both");

const pool = new sql.ConnectionPool({
  server: required("SQL_SERVER"),
  ...(port ? { port } : {}),
  database: required("SQL_DATABASE"),
  user: required("SQL_USER"),
  password: required("SQL_PASSWORD"),
  connectionTimeout: 3_500,
  requestTimeout: 8_000,
  options: {
    encrypt: process.env.SQL_ENCRYPT !== "false",
    trustServerCertificate: process.env.SQL_TRUST_SERVER_CERTIFICATE === "true",
    ...(instanceName ? { instanceName } : {}),
    appName: "E-Performance schema inspection",
  },
});

try {
  await pool.connect();
  const result = await pool.request().query(`
    SELECT
      s.name AS schemaName,
      t.name AS tableName,
      c.column_id AS ordinal,
      c.name AS columnName,
      ty.name AS dataType,
      c.max_length AS maxLength,
      c.is_nullable AS isNullable,
      counts.[rowCount] AS [rowCount]
    FROM sys.tables AS t
    JOIN sys.schemas AS s ON s.schema_id = t.schema_id
    JOIN sys.columns AS c ON c.object_id = t.object_id
    JOIN sys.types AS ty ON ty.user_type_id = c.user_type_id
    LEFT JOIN (
      SELECT object_id, SUM(rows) AS [rowCount]
      FROM sys.partitions
      WHERE index_id IN (0, 1)
      GROUP BY object_id
    ) AS counts ON counts.object_id = t.object_id
    ORDER BY s.name, t.name, c.column_id;
  `);

  let currentTable = "";
  for (const row of result.recordset) {
    const name = `${row.schemaName}.${row.tableName}`;
    if (name !== currentTable) {
      currentTable = name;
      process.stdout.write(`\n${name} (${row.rowCount ?? "?"} rows)\n`);
    }
    const nullable = row.isNullable ? "NULL" : "NOT NULL";
    const length = row.maxLength > 0 ? `(${row.maxLength})` : "";
    process.stdout.write(`  ${row.ordinal}. ${row.columnName} ${row.dataType}${length} ${nullable}\n`);
  }
} finally {
  await pool.close();
}

