---
title: Use FullVision on Your Phone
kind: job
section: Phone App
order: 1
summary: The phone app is FullVision laid out for a phone, for observing, grading and posting in the moment. It opens when a teacher signs in on a phone.
checked: 2026-12-29
window: 390x844
pages:
  - /dashboard
demo: /teacher-mobile/
labels:
  - Students
  - Observe
  - Grade
  - Bulletins
  - + Observe
  - Cece Adeyemi
  - Asked a great question in class
  - Undo
  - Write Your Own…
  - Strength
  - Growth
  - Concern
  - Note
  - What did you notice?
  - Add
  - Sweep
  - Plate Boundaries Explainer
  - PRF
  - Research Quality
  - Critical Analysis
  - Presentation
  - Return and Next
  - Missing
  - Excused
  - Late
  - Write a Bulletin
  - Words
  - Post
  - Post a Photo
  - Switch to Desktop
  - Private
  - Flag
  - Not Now
next:
  - record-observations
  - grade-an-assessment
walk:
  - do:
      - click .m-scard:has-text("Cece Adeyemi") >> role=button[name="+ Observe"]
    alt: The Students tab with Cece Adeyemi's card, and + Observe ringed.
  - do:
      - click role=button[name=/Asked a great question in class$/]
    alt: A list of ready-made lines for Cece Adeyemi, with Asked a great question in class ringed.
    crop: main
    done:
      see: text=Observation added
      alt: The message Observation added at the foot of Cece Adeyemi's card, with Undo beside it.
  - fresh: true
    do:
      - click .m-scard:has-text("Cece Adeyemi") >> role=button[name="+ Observe"]
      - click role=button[name="Write Your Own…"]
    alt: The list of ready-made lines, with Write Your Own ringed at the top.
  - do:
      - click role=button[name="Strength"]
      - fill [placeholder="What did you notice?"] | Explained the control variable to a partner.
      - click role=button[name="Add"]
    alt: A new observation about Cece A. marked Strength with a sentence typed, and Add ringed.
  - fresh: true
    do:
      - click role=tab[name="Grade"]
      - click text=Plate Boundaries Explainer
    alt: The Grade tab, with Plate Boundaries Explainer ringed.
  - do:
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Research Quality$/] >> text="PRF"
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Critical Analysis$/] >> text="PRF"
      - scroll .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Presentation$/]
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Presentation$/] >> text="PRF"
    alt: Amara Osei's work with PRF chosen on two criteria, and PRF ringed under Presentation.
  - do:
      - click role=button[name="Return and Next"]
    alt: The foot of the grading screen, with Return and Next ringed.
    done:
      see: text=Returned to Amara
      alt: The next student's work, with the message Returned to Amara.
  - fresh: true
    do:
      - click role=tab[name="Bulletins"]
      - click role=button[name="Write a Bulletin"]
    alt: The Bulletins tab, with Write a Bulletin ringed.
  - do:
      - fill role=textbox[name="Words"] | Bring your lab notebook on Friday.
      - click role=button[name="Post"]
    alt: A bulletin typed under Words, with Post ringed.
done:
  see: text=Bring your lab notebook on Friday.
  alt: The new bulletin in the class's list.
scenes:
  - say: 'Sign in on a phone, and FullVision opens laid out for it. The four tabs are at the foot of the screen.'
    steps:
      - point role=tablist @tabs
  - say: 'On the Students tab, each student has a card. To record something you noticed, tap Observe on the card.'
    steps:
      - point .m-scard:has-text("Cece Adeyemi") @student
      - click .m-scard:has-text("Cece Adeyemi") >> role=button[name="+ Observe"] @Observe
  - say: 'Tap a line, here Asked a great question in class. It is added at once. Undo takes it back.'
    steps:
      - click role=button[name=/Asked a great question in class$/] @class
      - point text=Observation added @added
  - say: 'To grade work, tap Grade, then the assessment.'
    steps:
      - click role=tab[name="Grade"]
      - click text=Plate Boundaries Explainer @assessment
  - say: 'Below the recording, tap a level for each criterion. P R F is Proficient. Scroll down to reach them all.'
    steps:
      - scroll .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Research Quality$/] @recording
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Research Quality$/] >> text="PRF" @level
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Critical Analysis$/] >> text="PRF" @Proficient
      - scroll .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Presentation$/] @Scroll
      - click .m-swiper-card[data-sid="st13"] >> role=radiogroup[name=/Presentation$/] >> text="PRF" @all
  - say: 'Then tap Return and Next. The student can see the grade, and the next one opens.'
    steps:
      - click role=button[name="Return and Next"]
---

The phone app has four tabs at the foot of the screen: **Students**, **Observe**, **Grade** and **Bulletins**.

## Record an Observation

1. On the **Students** tab, tap **+ Observe** on the student's card, here **Cece Adeyemi**. Swipe to reach another student.
2. Tap a ready-made line, here **Asked a great question in class**. The observation is added at once.

**Undo**, in the message, takes it back. On the **Observe** tab, **Sweep** lists the whole class, to record observations for one student after another.

## Write an Observation

1. Tap **+ Observe** on the student's card, here **Cece Adeyemi**, then **Write Your Own…**.
2. Tap **Strength**, **Growth**, **Concern** or **Note**, type under **What did you notice?**, then tap **Add**.

A **Concern** or a **Note** is marked **Private**. After a **Concern**, the app offers to flag the student: tap **Flag** Cece or **Not Now**.

## Grade and Return Work

1. Tap **Grade**, then the assessment, here **Plate Boundaries Explainer**.
2. Below the recording, tap a level on each criterion, here **PRF** (Proficient) for Amara Osei on **Research Quality**, **Critical Analysis** and **Presentation**.
3. Tap **Return and Next**. The student's work is returned and the next one opens.

The ⋯ menu at the top right marks the student **Missing**, **Excused** or **Late**. A quiz is graded on a computer.

## Post a Bulletin

1. Tap **Bulletins**, then **Write a Bulletin**.
2. Type under **Words**, then tap **Post**.

**Post a Photo** posts a picture taken on the spot.

## Use the Computer Layout Instead

The ⋯ menu at the top right of the **Students** tab has **Switch to Desktop**.
