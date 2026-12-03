---
date: 2025-07-30
draft: false
title: "Bio-EM Simulation in CST, Part 2: Replacing Organs or Tissues in a Voxel Model"
cover:
  image: "images/11.webp"
  alt: "Organ-level view of a voxel human body model"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Voxel Model
  - Bio-EM
  - Clinical Simulation
  - Poser
summary: "How to replace part of an encrypted CST human body model with a custom voxel model: Overwrite CAD shape and History List priorities make a lesion override the host tissue, and Cutting Plane and Transform put it in place."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s/j_xgAKlTpOmaosZ0JVZehg)

## Introduction

CST Studio Suite includes several high-resolution human body models. The bioheat equation adds dynamic parameters such as blood perfusion rate, metabolic rate and thermal convection coefficient, so the model can reproduce how the body regulates its temperature.

Most of those body models are licensed from Dassault Systèmes and third parties. They are encrypted and protected by IP law, so you cannot edit the geometry directly. Clinical work often needs a small change: a lesion, a different fat fraction, a resized organ.

A custom voxel model gives you a way around the lock without touching the licensed geometry. Import it over the region you want to change and use component priority to make it win.

## Approach

### The idea

A lesion model is a voxel model: a `.vox` info file, a material list and a material property file. Import it into the project and let it overlap the host body model.

Two CST rules make the replacement work:

- A component with higher priority overwrites a component with lower priority in the overlap.
- The Import Bio Model dialog controls whether the imported voxel data overwrites the existing CAD shape.

Import the human body model with Overwrite CAD shape off. Import the lesion with the option on. The voxel data lands on top of the host in the overlap. Repeat the import to add more regions, and raise the priority in the History List when the order matters.

### What the replacement can do

- Change material properties in a local region: fat fraction, organ size, tissue parameters.
- Replace a tissue or organ with a processed model: a lung cancer model in place of a healthy lung.

## Workflow

### 1. Import the human body model

1. Start a new, empty project and import the human body model.
2. In the Import Bio Model dialog, adjust the import region and clear Overwrite CAD shape.
3. Click OK. Open the History List: the human body model has priority -1.

![Figure 1 — Import/Export > Bio Models...](images/01.webp)

![Figure 2 — The Import Bio Model dialog with Overwrite CAD shape cleared](images/02.webp)

![Figure 3 — History List: the human body model block has priority -1](images/03.webp)

**If the body needs a pose.** The screenshots use the Static import option. For a non-default posture, choose PoserGUI instead and set the pose in CST Poser. Save the pose to a `.pose` file through the Save Pose option in the Pose menu before you import the replacement, and keep that file outside the project. The saved `.pose` file is what you can load in the next project.

### 2. Import the replacement model

1. Close any open dialogs and open Import Bio Model again.
2. Click Other..., select `<Current Directory>` and click OK. In Voxel Model Selection, select the voxel file.
3. Check the preview. Make sure Overwrite CAD shape is ticked. Click OK.
4. Decide whether to replace the material parameters of the host model.
5. Open the History List: the replacement has priority 0.

![Figure 4 — Import/Export > Bio Models...](images/04.webp)

![Figure 5 — The Import Bio Model dialog for a custom voxel model](images/05.webp)

![Figure 6 — Selecting the voxel file in Voxel Model Selection](images/06.webp)

![Figure 7 — Overwrite CAD shape ticked before the import](images/07.webp)

![Figure 8 — The replacement material list uses distinct names: Fat2, Bones2, Skin2, Muscle2, Blood2](images/08.webp)

![Figure 9 — When a material name already exists, CST asks whether to replace it](images/09.webp)

![Figure 10 — History List: the replacement block has priority 0](images/10.webp)

**Material names matter.** If a material in the replacement has the same name as a material in the host, CST asks whether to replace it. Answer Yes and the host material changes everywhere, not just under the lesion. Rename the replacement materials, as in Figure 8, before the import. That keeps the two material sets separate.

### 3. Position the replacement

The example moves a lung cancer model into the lungs. Treat the moves as a reference; the exact moves depend on your anatomy.

1. Turn on Cutting Plane to see a section through the body.
2. Select the replacement model, turn on Transform (Ctrl+T), and move it into the lung.
3. Turn on Wire Frame to check the position inside the body.

![Figure 11 — Cutting Plane view through the body](images/11.webp)

![Figure 12 — Transform Selected Object with the replacement selected](images/12.webp)

![Figure 13 — Wire Frame view of the replacement inside the lung region](images/13.webp)

### 4. Import more than one replacement

One voxel model may not cover everything. Repeat the import for each additional region.

1. Import the next voxel file with Overwrite CAD shape ticked.
2. Check the History List. The new block also starts at priority 0. Then decide:
   - No overlap with the first replacement: leave it at 0.
   - Overlap, or a required hierarchy: edit the priority to 1 in the History List.

![Figure 14 — Overwrite CAD shape ticked for the second replacement](images/14.webp)

![Figure 15 — History List: the second block has priority 0; edit it to 1 when the regions overlap](images/15.webp)

## Summary

- CST resolves overlaps by priority: higher-priority components overwrite lower-priority ones. Overwrite CAD shape plus the History List priority is what lets a custom voxel model sit on top of a licensed body model.
- Keep material names distinct between the host and the replacement. A collision triggers a replace prompt and can change the host material everywhere.
- The replacement only needs to cover the region you want to change, not the whole body.

---

{{< zsxq-cta bullets="Complete case walkthroughs with the model files I used|Step-by-step material and mesh setup for realistic biological models|The exact parameters that made the result converge|Ready-to-run project files, so you can skip the setup phase" >}}
