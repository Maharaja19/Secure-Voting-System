# Mandatory Voter Upload Fields - Quick Reference

## ALL FIELDS ARE REQUIRED

Your Excel file **MUST** have all 5 columns filled for every student:

| # | Column | Required | Example | Notes |
|---|--------|----------|---------|-------|
| 1 | **Name** | YES | `Rajesh Kumar` | Full name as per college records |
| 2 | **Email** | YES | `rajesh@college.edu.in` | Must match election domain |
| 3 | **RollNo** | YES | `2024CS01` | Roll number or student ID |
| 4 | **Phone** | YES | `9876543210` | 10-digit mobile number |
| 5 | **Image** | YES | `rajesh.jpg` | Photo filename (JPG/PNG) |

---

## Correct Format Example

```
| Name             | Email                  | RollNo   | Phone        | Image          |
|------------------|------------------------|----------|--------------|----------------|
| Rajesh Kumar     | rajesh@college.edu.in  | 2024CS01 | 9876543210   | rajesh.jpg     |
| Priya Sharma     | priya@college.edu.in   | 2024CS02 | 9876543211   | priya.png      |
| Mohammed Ali     | ali@college.edu.in     | 2024CS03 | 9876543212   | mohammed.jpg   |
| Sarah Thomas     | sarah@college.edu.in   | 2024CS04 | 9876543213   | sarah.png      |
| Amit Patel       | amit@college.edu.in    | 2024CS05 | 9876543214   | amit.jpg       |
```

**All rows complete** → Will be uploaded successfully

---

## Incorrect Examples (Will Be Skipped)

### Missing Phone Number
```
| Name             | Email                  | RollNo   | Phone | Image          |
|------------------|------------------------|----------|-------|----------------|
| Rajesh Kumar     | rajesh@college.edu.in  | 2024CS01 |       | rajesh.jpg     |
```
**Result**: Row skipped - Phone is required

---

### Missing Image Filename
```
| Name             | Email                  | RollNo   | Phone        | Image |
|------------------|------------------------|----------|--------------|-------|
| Priya Sharma     | priya@college.edu.in   | 2024CS02 | 9876543211   |       |
```
**Result**: Row skipped - Image is required

---

### Missing Multiple Fields
```
| Name             | Email                  | RollNo | Phone | Image |
|------------------|------------------------|--------|-------|-------|
| Mohammed Ali     | ali@college.edu.in     |        |       |       |
```
**Result**: Row skipped - Missing RollNo, Phone, and Image

---

## Validation Rules

### 1. Name Field
- Accept: Any alphabetic characters with spaces
- Accept: Numbers in names (e.g., "John Smith II")
- Reject: Empty or blank

### 2. Email Field
- Must be valid email format
- Must match election's allowed domain
- Cannot be duplicate (same email + election)

### 3. RollNo Field
- Accept: Alphanumeric (e.g., "CS101", "2024CSB001")
- Accept: Special characters (e.g., "CS-101-A")
- Reject: Empty or blank

### 4. Phone Field
- Accept: 10-digit Indian numbers
- Accept: Numbers with/without country code
- Reject: Empty or less than 10 digits

### 5. Image Field
- Accept: `.jpg`, `.jpeg`, `.png` extensions
- Accept: Descriptive filenames (e.g., "rajesh_2024.jpg")
- Reject: Empty or invalid formats

---

## Error Messages

When upload fails, you'll see:

```
No students were added. Please check that your Excel file has 
ALL required columns: Name, Email, RollNo, Phone, and Image 
(case-insensitive), and that email domains match the election's 
allowed domain.
```

### Debug Output (Console)
```
Skipping row - Missing required field(s): 
Name=Rajesh Kumar, Email=rajesh@college.edu.in, 
RollNo=2024CS01, Phone=, Image=rajesh.jpg
```

This tells you exactly which field is missing!

---

## Common Issues & Solutions

### Issue 1: Some Rows Skipped
**Problem**: Only 45 out of 50 students added  
**Solution**: Check the 5 missing rows for empty cells

### Issue 2: All Rows Skipped
**Problem**: 0 students added from 50 rows  
**Solution**: 
1. Verify column headers are correct
2. Check if ANY row has missing data
3. Ensure email domains match

### Issue 3: "Invalid Column" Error
**Problem**: System doesn't recognize columns  
**Solution**: Use exact headers: `Name`, `Email`, `RollNo`, `Phone`, `Image`

---

## Pre-Upload Checklist

Before clicking "Initiate Bulk Upload":

- [ ] All 5 columns present in Excel
- [ ] No empty cells in any row
- [ ] Email domains match election
- [ ] Phone numbers are 10 digits
- [ ] Image filenames end with .jpg or .png
- [ ] File saved as .xlsx or .xls
- [ ] Photos ready in separate folder

---

## After Successful Upload

You'll see:
```
Students uploaded successfully
   - Students Added: 50
   - Total Rows: 50
   - Skipped Rows: 0
```

### Next Steps:
1. Upload actual photo files to `backend/uploads/student-photos/{electionId}/`
2. Match filenames exactly as in Excel
3. Test face verification with sample student

---

## Quick Test Template

Copy this into Excel to test:

```
Name,Email,RollNo,Phone,Image
Test Student1,test1@college.edu.in,TEST001,9999999991,test1.jpg
Test Student2,test2@college.edu.in,TEST002,9999999992,test2.jpg
Test Student3,test3@college.edu.in,TEST003,9999999993,test3.jpg
```

Replace `college.edu.in` with your actual domain!

---

## Support

If issues persist:
1. Check console logs for specific errors
2. Verify Excel format matches template
3. Ensure all photos exist and are < 5MB
4. Contact system administrator

---

**Version**: 2.0 (All Fields Mandatory)  
**Last Updated**: March 2026  
**Applies To**: Voting System v1.0+
