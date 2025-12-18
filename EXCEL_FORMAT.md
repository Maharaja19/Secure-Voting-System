# Excel File Format for Student Upload

## Required Columns

Your Excel file must have the following column headers (case-insensitive):

1. **Name** - Student's full name
   - Acceptable variations: `Name`, `name`, `NAME`

2. **Email** - Student's email address
   - Acceptable variations: `Email`, `email`, `EMAIL`
   - Must match the election's allowed domain

3. **RollNo** - Student's roll number
   - Acceptable variations: `RollNo`, `rollNo`, `ROLLNO`, `RollNumber`, `rollNumber`, `ROLLNUMBER`

4. **Phone** - Student's phone number (optional)
   - Acceptable variations: `Phone`, `phone`, `PHONE`
   - Used for SMS notifications (if enabled)

## Example Format

```
| Name          | Email                    | RollNo        | Phone        |
|---------------|--------------------------|---------------|--------------|
| John Doe      | john.doe@college.edu     | 12345         | 9876543210   |
| Jane Smith    | jane.smith@college.edu   | 12346         | 9876543211   |
```

**Note:** The `Phone` column is optional. `Name`, `Email`, and `RollNo` are required. The `Phone` column is used for SMS notifications when enabled.

## Important Notes

1. **First row must be headers** - The first row should contain the column names
2. **Email domain must match** - All email addresses must use the domain specified in the election's `allowedDomain` field
3. **All three columns are required** - Rows missing any of the required columns will be skipped
4. **Duplicate emails** - If a student with the same email already exists for the election, that row will be skipped
5. **Additional columns** - You can include additional columns (like Address, etc.) and they will be ignored. The system reads `Name`, `Email`, `RollNo`, and optionally `Phone` columns.

## File Format

- Supported formats: `.xlsx`, `.xls`
- File must be a valid Excel spreadsheet
- Only the first sheet will be processed

