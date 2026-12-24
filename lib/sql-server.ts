import "server-only";

import sql, { type config as SqlConfig, type ConnectionPool } from "mssql";

const globalForSql = globalThis as typeof globalThis & {
  sqlServerPool?: Promise<ConnectionPool>;
};

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function getSqlConfig(): SqlConfig {
  const portValue = process.env.SQL_PORT?.trim();
  const port = portValue ? Number(portValue) : undefined;
  if (portValue && (!Number.isInteger(port) || port! < 1 || port! > 65535)) {
    throw new Error("SQL_PORT must be a valid TCP port number");
  }

  const instanceName = process.env.SQL_INSTANCE?.trim();
  if (instanceName && port) {
    throw new Error("Set either SQL_PORT or SQL_INSTANCE, not both");
  }

  return {
    server: required("SQL_SERVER"),
    ...(port ? { port } : {}),
    database: required("SQL_DATABASE"),
    user: required("SQL_USER"),
    password: required("SQL_PASSWORD"),
    connectionTimeout: 3_500,
    requestTimeout: 8_000,
    pool: { min: 0, max: 10, idleTimeoutMillis: 30_000 },
    options: {
      encrypt: process.env.SQL_ENCRYPT !== "false",
      trustServerCertificate: process.env.SQL_TRUST_SERVER_CERTIFICATE === "true",
      ...(instanceName ? { instanceName } : {}),
      appName: "E-Performance",
    },
  };
}

export function getSqlServerPool() {
  if (!globalForSql.sqlServerPool) {
    globalForSql.sqlServerPool = new sql.ConnectionPool(getSqlConfig()).connect().catch((error) => {
      globalForSql.sqlServerPool = undefined;
      throw error;
    });
  }
  return globalForSql.sqlServerPool;
}

