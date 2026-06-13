# Student Photo Upload Guide for Face Recognition

## Overview

This guide explains how to upload student photos along with voter data for face recognition verification.

---

## Excel File Format

### Required Columns (ALL MANDATORY)

| Column | Description | Example | Required |
|--------|-------------|---------|----------|
| **Name** | Student's full name | `Rajesh Kumar` | Yes |
| **Email** | Institutional email | `rajesh@college.edu.in` | Yes |
| **RollNo** | Roll number/Student ID | `2024CS01` | Yes |
| **Phone** | Mobile number for SMS | `9876543210` | Yes |
| **Image** | Photo filename | `rajesh.jpg` | Yes |

**IMPORTANT**: ALL 5 columns are REQUIRED. Rows with any missing fields will be automatically skipped.

---

## Sample Excel Data

```
| Name             | Email                  | RollNo   | Phone        | Image          |
|------------------|------------------------|----------|--------------|----------------|
| Rajesh Kumar     | rajesh@college.edu.in  | 2024CS01 | 9876543210   | rajesh.jpg     |
| Priya Sharma     | priya@college.edu.in   | 2024CS02 | 9876543211   | priya.png      |
| Mohammed Ali     | ali@college.edu.in     | 2024CS03 | 9876543212   | mohammed.jpg   |
| Sarah Thomas     | sarah@college.edu.in   | 2024CS04 | 9876543213   | sarah.png      |
| Amit Patel       | amit@college.edu.in    | 2024CS05 | 9876543214   | amit.jpg       |
```

**Note**: All 5 columns must be filled. Empty cells will cause that row to be skipped.

---

## Photo Requirements

### Technical Specifications

- **Format**: JPG, JPEG, or PNG
- **Size**: Maximum 5MB per photo
- **Resolution**: Minimum 640x480 pixels, recommended 1280x720
- **Aspect Ratio**: 4:3 or 16:9
- **File Naming**: Use student email or roll number (e.g., `rajesh.jpg` or `2024CS01.png`)

### Photo Quality Guidelines

**DO:**
- Use recent photos (taken within last 6 months)
- Ensure good, even lighting on the face
- Capture neutral expression with mouth closed
- Look directly at the camera
- Use plain background (white or light colored)
- Show full face from hairline to chin
- Keep eyes open and clearly visible

**DON'T:**
- Use group photos or cropped images
- Include hats, caps, or head coverings (unless religious)
- Use sunglasses or tinted glasses
- Apply heavy makeup or filters
- Use old/outdated photos
- Include other people in the frame
- Use blurry or pixelated images

---

## Photo Storage Structure

Organize photos in a folder structure like this:

```
backend/
├── uploads/
│   └── student-photos/
│       ├── election-id-123/
│       │   ├── rajesh.jpg
│       │   ├── priya.png
│       │   ├── mohammed.jpg
│       │   ├── sarah.png
│       │   └── amit.jpg
```

---

## Upload Process

### Step 1: Prepare Photos
1. Collect student photos meeting the requirements above
2. Rename files to match student email or roll number
3. Store all photos in a single folder

### Step 2: Create Excel File
1. Open Microsoft Excel or Google Sheets
2. Create columns: Name, Email, RollNo, Phone (optional), Image
3. Fill in student data
4. In the Image column, enter the exact filename (e.g., `rajesh.jpg`)

### Step 3: Upload to System
1. Login as Faculty
2. Navigate to **Voter Management** → **Upload Excel**
3. Select the election
4. Choose notification method (Email/SMS/Both)
5. Upload the Excel file (.xlsx format)
6. Click **Initiate Bulk Upload**

### Step 4: Upload Photos (Manual Step)
After uploading the Excel file, upload the photos separately:
1. Go to **Voter Management** → **Photo Upload**
2. Select the same election
3. Upload the folder containing all student photos
4. System will automatically match photos to students based on filename

---

## How It Works

1. **Excel Upload**: System reads student data including image filenames
2. **Photo Matching**: System matches uploaded photos to students by filename
3. **Storage**: Photos stored securely, referenced by URL in database
4. **Face Encoding**: During student login, system captures live photo and compares with uploaded reference
5. **Verification**: If match confirmed, student can proceed to vote

---

## Database Fields

The system stores the following in the Student collection:

```javascript
{
  name: "Rajesh Kumar",
  email: "rajesh@college.edu.in",
  rollNumber: "2024CS01",
  phone: "9876543210",
  photoUrl: "uploads/student-photos/election-id-123/rajesh.jpg",
  photoUploaded: true,
  faceEncoding: [/* 128 numbers */],
  faceVerified: false,
  electionId: "ObjectId(...)"
}
```

---

## Error Handling

### Common Issues

**Issue**: "Image not found"
- **Solution**: Check that filename in Excel matches actual file name exactly (case-sensitive)

**Issue**: "Invalid image format"
- **Solution**: Ensure photos are JPG, JPEG, or PNG format

**Issue**: "Photo too large"
- **Solution**: Compress images to under 5MB using tools like TinyPNG

**Issue**: "Multiple faces detected"
- **Solution**: Use individual photos, not group photos

---

## Privacy & Security

- 🔒 Photos are encrypted at rest
- Access restricted to authorized faculty only
- 🗑️ Photos deleted after election completion (optional)
- 📊 Used only for face verification during voting
- Never shared with third parties

---

## Best Practices

1. **Consistency**: Use same photo style for all students
2. **Quality over quantity**: Better to have no photo than a poor quality one
3. **Recent photos**: Update photos every semester/year
4. **Backup**: Keep backup copies of all uploaded photos
5. **Testing**: Test face verification with sample students before election day

---

## Troubleshooting

### Students Can't Be Verified

1. Check if photo was uploaded successfully
2. Verify photo quality meets requirements
3. Ensure good lighting during live verification
4. Allow student to retry with different angles

### Photo Upload Fails

1. Check file size (must be < 5MB)
2. Verify file format (JPG/PNG only)
3. Ensure stable internet connection
4. Try uploading in smaller batches

---

## Support

For technical support or questions about photo uploads, contact the system administrator.

---

**Last Updated**: March 2026  
**Version**: 1.0
