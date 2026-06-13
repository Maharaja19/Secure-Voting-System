# 📊 Excel Template for Voter Upload with Photos

## Copy This Format

### Excel Columns (First Row = Headers)

```
Name             | Email                  | RollNo   | Phone        | Image
-----------------|------------------------|----------|--------------|------------------
Rajesh Kumar     | rajesh@college.edu.in  | 2024CS01 | 9876543210   | rajesh.jpg
Priya Sharma     | priya@college.edu.in   | 2024CS02 | 9876543211   | priya.png
Mohammed Ali     | ali@college.edu.in     | 2024CS03 |              | mohammed.jpg
Sarah Thomas     | sarah@college.edu.in   | 2024CS04 | 9876543213   | sarah.png
Amit Patel       | amit@college.edu.in    | 2024CS05 | 9876543214   | amit.jpg
```

---

## Column Rules

### Required Columns (ALL MANDATORY)
- **Name**: Student's full name
- **Email**: College email address (must match election domain)
- **RollNo**: Roll number or student ID
- **Phone**: Mobile number for SMS notifications
- **Image**: Photo filename (JPG or PNG format)

**⚠️ IMPORTANT**: ALL 5 columns are REQUIRED. Rows with missing fields will be skipped.

---

## Photo Filename Examples

**Correct:**
- `rajesh.jpg`
- `priya_sharma.png`
- `2024CS01.jpg`
- `amit_patel_2024.png`

❌ **Incorrect:**
- `IMG_1234.jpg` (unclear which student)
- `photo.jpg` (generic name)
- `Rajesh Photo Final Version 2.jpg` (too long, spaces)

---

## How to Create the Excel File

### Method 1: Microsoft Excel
1. Open Microsoft Excel
2. Create new workbook
3. In Row 1, enter headers: `Name`, `Email`, `RollNo`, `Phone`, `Image`
4. Fill in student data from Row 2 onwards
5. Save as `.xlsx` format

### Method 2: Google Sheets
1. Open Google Sheets
2. Create new spreadsheet
3. Add headers in Row 1
4. Fill in data
5. Download as `.xlsx` (File → Download → Microsoft Excel)

### Method 3: CSV Alternative
1. Create text file with `.csv` extension
2. Use comma-separated values:
```csv
Name,Email,RollNo,Phone,Image
Rajesh Kumar,rajesh@college.edu.in,2024CS01,9876543210,rajesh.jpg
Priya Sharma,priya@college.edu.in,2024CS02,9876543211,priya.png
```
3. Convert to Excel if needed

---

## Photo Organization

### Folder Structure
```
student-photos/
├── rajesh.jpg
├── priya.png
├── mohammed.jpg
├── sarah.png
└── amit.jpg
```

### Photo Naming Convention
- Match the `Image` column in Excel exactly
- Case-sensitive: `Rajesh.jpg` ≠ `rajesh.jpg`
- Use lowercase recommended for consistency

---

## Upload Checklist

Before uploading:
- [ ] **ALL 5 columns present**: Name, Email, RollNo, Phone, Image
- [ ] No blank cells in any column
- [ ] Email domains match election (e.g., `@college.edu.in`)
- [ ] No blank rows in middle of data
- [ ] Photo filenames are clear and descriptive
- [ ] Photos are in JPG or PNG format
- [ ] Each photo is under 5MB
- [ ] File saved as `.xlsx` or `.xls`

**⚠️ WARNING**: Any row with missing data will be automatically skipped!

---

## Quick Test

### Sample Data (Copy & Paste)

| Name | Email | RollNo | Phone | Image |
|------|-------|--------|-------|-------|
| Test Student1 | test1@gct.ac.in | TEST001 | 9999999991 | test1.jpg |
| Test Student2 | test2@gct.ac.in | TEST002 | 9999999992 | test2.jpg |
| Test Student3 | test3@gct.ac.in | TEST003 | | test3.jpg |

Replace with your actual college domain!

---

## Common Mistakes

❌ **Wrong Headers**
```
Student Name | E-mail | Roll Number  ← Will NOT work
```

**Correct Headers**
```
Name | Email | RollNo  ← Will work
```

❌ **Missing Required Fields**
```
John Doe | john@college.edu.in | CS101 |  |  ← Missing Phone and Image
```

**Complete Data (ALL 5 FIELDS)**
```
John Doe | john@college.edu.in | CS101 | 9876543210 | john.jpg | ✓
```

---

## After Upload

1. System creates student records
2. Stores photo filenames in database
3. Sends registration emails with referral code
4. Students can login using email + referral code
5. During first login, student's face is captured and verified against uploaded photo

---

## Need Help?

If upload fails:
1. Check column headers are correct
2. Verify no special characters in names
3. Ensure email format is valid
4. Check image filenames exist
5. Review error message from system

---

**Template Version**: 1.0  
**Last Updated**: March 2026
