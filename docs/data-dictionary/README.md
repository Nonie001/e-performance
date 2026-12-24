# SQL Server data structure

Source workbook: `Data Structure.xlsx` (kept locally in this folder; ignored by Git because it contains employee personal data).

## Tables in `HR_Evaluation_Master`

| Table | Approx. rows in workbook | Columns / purpose |
| --- | ---: | --- |
| `T_UserCredentials` | 719 | `username`, `password`, `empId`, `SUP_Code`, `DIV_Code`, `GM_Code`, `DUP_Code`, `MD_Code`, `Department`, `Branch_Code`; login and reporting hierarchy. |
| `T_Emp_Master` | 718 | `empId`, `Name`, `Branch`, `Department`, `Position`; employee profile. |
| `T_Emp_EF` | 819 | `empId`, `EF_Name`, `EF_Code`; employee-to-evaluation-form assignment. |
| `T_EF_Master` | 25 | `EF_No`, `EF_Type`, `EF_Detail`; evaluation category definitions. |
| `T_EF_Detail` | 650 | `EF_Code`, `EF_No`, `EF_Code_No`, `EF_Detail_Position`, `Score`; form criteria and score values. |
| `T_EF_Name` | 27 | `EF_Code`, `EF_Name`; evaluation form names. |
| `T_DIV_CODE` | 12 | `DIV_EmpID`, `DIV_Name`, `DIV_Code`; division manager lookup. |
| `T_DIV_Department` | 51 | `DIV_code`, `Department`; division-to-department mapping. |
| `T_GM_CODE` | 12 | `GM_Emp_ID`, `GM_Name`, `Branch`; general manager lookup. |
| `T_DUP_CODE` | 6 | `DUP_Emp_ID`, `DUP_Name`, `Branch`; deputy managing director lookup. |
| `Description` | 25 | Field descriptions for the credential/hierarchy data. |
| `Note` | 625 | Legacy hierarchy/reference extract; includes `รหัส`, employee name, position, department, `SUP_Code`, `DIV_Code`, `GM_Code`, `DUP_Code`, `MD_Code`, and secondary ID/manager columns `ID`, `2nd`. |
| `ชีต4` | 1,167 | HR master export with employee ID, name, national ID, gender, birth date, contact, education, hire date, current title, organization, tenure, and status. Highly sensitive HR personal data. |

## Application mapping

- Login: `T_UserCredentials.username` / `.password`; employee identity is `.empId`.
- Employee profile: join `T_UserCredentials.empId` to `T_Emp_Master.empId` for name, branch, department, and position.
- Supervisor's direct reports: compare the signed-in employee ID to `T_UserCredentials.SUP_Code`. Manager-level scopes can use `DIV_Code`, `GM_Code`, `DUP_Code`, and `MD_Code` as appropriate.
- Assigned evaluation: join `T_Emp_EF.empId` to the employee, then `EF_Code` to `T_EF_Name` and `T_EF_Detail`; `T_EF_Master` provides category details.
- `T_DIV_CODE`, `T_GM_CODE`, `T_DUP_CODE`, and `T_DIV_Department` support role/name and department lookups.

## Notes before implementing queries

- Treat employee IDs and hierarchy codes as strings to preserve leading zeroes. The workbook contains some ID-like values stored as numbers, so inspect SQL column types and actual values before deciding how to normalize them.
- `T_UserCredentials.password` appears to contain legacy password values. Confirm whether they are plaintext, encoded, or hashed before implementing authentication or password changes. Prefer migrating to a modern password hash rather than storing new passwords in plaintext.
- `T_UserCredentials` has 719 data rows while `T_Emp_Master` has 718. Check for missing or duplicate IDs and define safe behavior for ambiguous matches.
- The workbook lists `Description`, `Note`, and `ชีต4` as sheets as well as the ten `T_*` tables. Confirm whether those three are actual SQL Server tables or documentation/export tabs before referencing them in application SQL.
- The workbook does not describe round-two score records, form submission status, or HR score/KPI totals. Those existing application features need additional SQL sources or a product decision before they can be migrated.

## Verified SQL Server schema

Connection was confirmed against the supplied public endpoint on 2026-12-15. SQL Server reports these ten application tables: `T_UserCredentials` (719 rows), `T_Emp_Master` (718), `T_Emp_EF` (819), `T_EF_Master` (25), `T_EF_Detail` (650), `T_EF_Name` (27), `T_DIV_CODE` (12), `T_DIV_Department` (51), `T_GM_CODE` (12), and `T_DUP_CODE` (6). The `Description` table also exists (25 rows). The workbook-only `Note` and `ชีต4` tabs are not SQL Server tables in this database. IDs/codes and passwords are `nvarchar`, and all inspected columns allow NULL.
