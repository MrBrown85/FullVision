---
title: Add Work Done on Paper
kind: job
section: Assignments
order: 7
summary: Photos and scans of paper work are added to an assessment for the whole class at once. Each file goes to the student named in its file name.
checked: 2026-12-29
pages:
  - /assignments
  - /add-work
keywords:
  - scan
  - photo
  - upload
  - PDF
  - hand in
labels:
  - Assignments
  - Energy Transfer Investigation
  - Add Work for the Class
  - Choose Files…
  - Yes
  - Someone Else
  - Choose a Student
  - On Paper
  - Add Work for
  - Students
  - Drop here, or click to choose
  - Split a Scan…
next:
  - grade-an-assessment
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Energy Transfer Investigation"]
      - click main >> role=button[name="Energy Transfer Investigation"]
    alt: The list of assessments, with Energy Transfer Investigation ringed.
    crop: main
  - do:
      - scroll role=article[name="Energy Transfer Investigation"] >> role=region >> nth=0
      - click role=button[name=/^More for Energy Transfer Investigation/]
      - hover role=menuitem[name="Add Work for the Class"]
      - click role=menuitem[name="Add Work for the Class"]
      - wait 1000
    alt: The ⋯ menu open on Energy Transfer Investigation, with Add Work for the Class ringed.
    crop: main
  - do:
      - upload button:text-is("Choose Files…") + input[type=file] | assets/sample-work/energy-lab-cece-1.jpg
      - wait 1500
    ring: role=button[name="Choose Files…"]
    alt: The page Add Work for the Class, with Choose Files ringed at the left and the class list at the right.
    crop: main
  - do:
      - click role=button[name=/^Yes, Cece/]
      - wait 1000
    alt: The file waiting at the left with the question Is this Cece, and Yes, Cece ringed.
    crop: main
  - do:
      - click role=row[name=/^Noor Al-Rashid/] >> role=button[name="On Paper"]
    alt: Cece Adeyemi's photo in the class list, and On Paper ringed beside Noor Al-Rashid.
    crop: main
  - do:
      - click role=button[name=/^Add Work for \d+ Student/]
      - wait 3000
    alt: Two students ready, with Add Work for 2 Students ringed at the top right.
    crop: main
done:
  see: role=heading[name=/^Still Not In/]
  alt: The message that work was added, above the list of students whose work is still not in.
  crop: main
video: add-work-done-on-paper.mp4
length: 1:01
scenes:
  - say: 'Photos and scans of paper work can be added for the whole class at once. Open Assignments and select the assessment. This one is Energy Transfer Investigation.'
    steps:
      - click role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="Energy Transfer Investigation"] @select
      - click main >> role=button[name="Energy Transfer Investigation"] @Investigation
  - say: 'Open the menu at its top right, and choose Add Work for the Class.'
    steps:
      - scroll role=article[name="Energy Transfer Investigation"] >> role=region >> nth=0 @Open
      - click role=button[name=/^More for Energy Transfer Investigation/] @right
      - click role=menuitem[name="Add Work for the Class"] @Class
  - say: 'Use Choose Files to select the photos or PDFs. Each one is matched to a student by its file name.'
    steps:
      - point role=button[name="Choose Files…"] @Use
      - upload button:text-is("Choose Files…") + input[type=file] | assets/sample-work/energy-lab-cece-1.jpg @PDFs
  - say: 'If the match is not certain, the file waits here and asks. This one is for Cece, so choose Yes.'
    speak: 'If the match is not certain, the file waits here and asks. This one is for Ceecee, so choose Yes.'
    steps:
      - click role=button[name=/^Yes, Cece/] @Yes
  - say: 'When work stays on paper, choose On Paper beside the name.'
    steps:
      - click role=row[name=/^Noor Al-Rashid/] >> role=button[name="On Paper"] @beside
  - say: 'Nothing is added until the last step. The button at the top right gives the number of students. Choose Add Work to finish.'
    steps:
      - click role=button[name=/^Add Work for \d+ Student/] @Work
  - say: 'The message shows what was added. Everyone else is listed under Still Not In.'
    steps:
      - point role=heading[name=/^Still Not In/] @listed
---

1. Choose **Assignments**.
2. Select the assessment, here **Energy Transfer Investigation**.
3. Open its ⋯ menu and choose **Add Work for the Class**.
4. Open **Choose Files…** and select the photos or PDFs. In Demo Mode, any photo will do.
5. If a file asks whose it is, choose **Yes**, here for Cece Adeyemi. If the guess is wrong, choose **Someone Else**.
6. If a student's work stays on paper, choose **On Paper** beside the name, here Noor Al-Rashid.
7. Choose **Add Work for** 2 **Students**. The number is how many are ready. Nothing is added before this.

The message counts files and paper separately: here, work added for 1 student, and 1 set to Handed in on paper. Everyone else is listed under Still Not In.

A file named for a student goes to that student without asking. A file with no name in it waits at the left. Open **Choose a Student** beside it and select the name.

To add files for one student only, choose **Drop here, or click to choose** beside the name.

One PDF of the whole class is divided with **Split a Scan…**: set the pages for each student, then type a name on each piece.
