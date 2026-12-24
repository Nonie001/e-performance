import "server-only";

import { getSqlServerPool } from "@/lib/sql-server";

export class DatabaseConfigurationError extends Error {}
export class DatabaseRequestError extends Error {}
export class DatabaseTimeoutError extends Error {}

export type AuthenticatedEmployee = { employeeId: string; rowNumber: number; mustChangePassword: boolean };
type ScoreBreakdown = { training: number | null; leave: number | null; warning: number | null; meeting: number | null; health: number | null };
type ScoreMaximums = { training: number | null; leave: number | null; warning: number | null; meeting: number | null };
export type EmployeeProfile = {
  employeeId: string; firstName: string; lastName: string; formUrl: string | null;
  prefilledFormUrl: string | null; department: string; project: string;
  hrScore: number | null; hrFullScore: number | null; hrPastPerformanceScore: number | null;
  hrScoreBreakdown: ScoreBreakdown | null; hrScoreMaximums: ScoreMaximums | null;
};
export type SupervisorReport = {
  employeeId: string; firstName: string; lastName: string; department: string;
  project: string; position: string; evaluationUrl: string | null;
  selfEvaluationScore: number | null; supervisorEvaluationScore: number | null;
};
export type SupervisorDashboard = { isSupervisor: boolean; scoreSourceAvailable: boolean; reports: SupervisorReport[] };
export type SupervisorReview = {
  report: SupervisorReport; scoreSourceAvailable: boolean; hrScore: number | null;
  hrFullScore: number | null; hrPastPerformanceScore: number | null;
  hrScoreBreakdown: ScoreBreakdown | null; hrScoreMaximums: ScoreMaximums | null;
  selfSubmission: { status: "submitted" | "not_submitted" | "unavailable"; formCode: string | null };
};

function normalizeId(value: unknown) {
  const text = String(value ?? "").trim();
  return /^\d+$/.test(text) ? text.padStart(6, "0") : text;
}
function text(value: unknown) { return value == null ? "" : String(value).trim(); }
function splitName(value: unknown) {
  const parts = text(value).split(/\s+/);
  return { firstName: parts.shift() ?? "", lastName: parts.join(" ") };
}
function asReport(row: Record<string, unknown>): SupervisorReport {
  const name = splitName(row.Name);
  return {
    employeeId: normalizeId(row.empId), firstName: name.firstName, lastName: name.lastName,
    department: text(row.Department), project: text(row.Branch), position: text(row.Position),
    evaluationUrl: null, selfEvaluationScore: null, supervisorEvaluationScore: null,
  };
}
async function employeeById(employeeId: string) {
  const pool = await getSqlServerPool();
  const result = await pool.request().input("employeeId", employeeId).query(`
    SELECT TOP (2) e.empId, e.Name, e.Branch, e.Department, e.Position
    FROM dbo.T_Emp_Master AS e
    WHERE RIGHT(REPLICATE('0', 6) + LTRIM(RTRIM(CONVERT(varchar(100), e.empId))), 6) = @employeeId
  `);
  return result.recordset;
}

export async function authenticateEmployee(username: string, password: string): Promise<AuthenticatedEmployee | null> {
  const pool = await getSqlServerPool();
  const result = await pool.request().input("username", username.trim()).input("password", password)
    .query(`SELECT TOP (2) empId FROM dbo.T_UserCredentials
      WHERE LTRIM(RTRIM(CONVERT(nvarchar(200), username))) = @username
      AND LTRIM(RTRIM(CONVERT(nvarchar(200), password))) = @password`);
  if (result.recordset.length !== 1) return null;
  return { employeeId: normalizeId(result.recordset[0].empId), rowNumber: 0, mustChangePassword: false };
}

export async function getEmployeeProfile(employeeId: string, _rowNumber?: number): Promise<EmployeeProfile> {
  const rows = await employeeById(normalizeId(employeeId));
  if (rows.length !== 1) throw new DatabaseRequestError("ไม่พบข้อมูลพนักงานหรือมีรหัสซ้ำในฐานข้อมูล");
  const row = asReport(rows[0]);
  return { ...row, formUrl: null, prefilledFormUrl: null, hrScore: null, hrFullScore: null,
    hrPastPerformanceScore: null, hrScoreBreakdown: null, hrScoreMaximums: null };
}

export async function getSupervisorDashboard(employeeId: string, _rowNumber?: number): Promise<SupervisorDashboard> {
  const pool = await getSqlServerPool();
  const result = await pool.request().input("employeeId", normalizeId(employeeId)).query(`
    SELECT e.empId, e.Name, e.Branch, e.Department, e.Position
    FROM dbo.T_UserCredentials AS c
    INNER JOIN dbo.T_Emp_Master AS e ON
      RIGHT(REPLICATE('0', 6) + LTRIM(RTRIM(CONVERT(varchar(100), c.empId))), 6) =
      RIGHT(REPLICATE('0', 6) + LTRIM(RTRIM(CONVERT(varchar(100), e.empId))), 6)
    WHERE RIGHT(REPLICATE('0', 6) + LTRIM(RTRIM(CONVERT(varchar(100), c.SUP_Code))), 6) = @employeeId
    ORDER BY e.Name`);
  const reports = result.recordset.map((row: Record<string, unknown>) => asReport(row));
  return { isSupervisor: reports.length > 0, scoreSourceAvailable: false, reports };
}

export async function getSupervisorReview(employeeId: string, _rowNumber: number, targetEmployeeId: string): Promise<SupervisorReview | null> {
  const team = await getSupervisorDashboard(employeeId);
  const report = team.reports.find((item) => item.employeeId === normalizeId(targetEmployeeId));
  if (!report) return null;
  return { report, scoreSourceAvailable: false, hrScore: null, hrFullScore: null,
    hrPastPerformanceScore: null, hrScoreBreakdown: null, hrScoreMaximums: null,
    selfSubmission: { status: "unavailable", formCode: null } };
}

export async function changeEmployeePassword(employeeId: string, _rowNumber: number, password: string) {
  const pool = await getSqlServerPool();
  const result = await pool.request().input("employeeId", normalizeId(employeeId)).input("password", password).query(`
    UPDATE dbo.T_UserCredentials SET password = @password
    WHERE RIGHT(REPLICATE('0', 6) + LTRIM(RTRIM(CONVERT(varchar(100), empId))), 6) = @employeeId;
    SELECT @@ROWCOUNT AS affected;
  `);
  if (result.recordset?.[0]?.affected !== 1) throw new DatabaseRequestError("ไม่พบข้อมูลบัญชีหรือพบรหัสซ้ำ ไม่ได้เปลี่ยนรหัสผ่าน");
}
