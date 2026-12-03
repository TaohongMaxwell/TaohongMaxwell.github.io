---
date: 2025-07-23
draft: false
title: "Simulating a Phone in Your Hand: CTIA Hand Phantoms in CST"
cover:
  image: "images/01.webp"
  alt: "CTIA hand phantoms: static fold, posable PDA at 0/15/30 degrees, and a wide grip"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Hand Phantom
  - CTIA
  - 5G
  - Device Modeling
summary: "A walkthrough of CTIA hand phantoms in CST Studio Suite 2025 and Bio Extension 4.5: the two import paths, the eight hand model options, the difference between static and posable models, and how the finger parameters drive the automatic grip on the Dummy Phone 72mm example."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485773&idx=1&sn=20e3f3bafac44d8e672465d5dfc969c2)

## Introduction

A phone is not used in free space. The user's hand blocks part of the radiation, detunes the antenna and changes the pattern. At mmWave frequencies the blockage is severe enough that a design which looks fine in simulation can fail in the lab. CTIA defined a set of standard hand phantoms for this case, and CST ships them with the Bio Extension.

The examples below use CST Studio Suite 2025 and Bio Extension 4.5. The Dummy Phone 72mm project from the component library serves as the phone under test.

![Figure 1 — Static fold model, a posable left-hand PDA model at 0, 15 and 30 degrees, and the WCS orientation for a wide grip](images/01.webp)

## What the CTIA hand phantoms are

The Wireless Association (CTIA) developed the models for holding different phone types, to support its OTA certification tests. Device makers and test labs use them in EM simulation, for TRP and TIS measurements, and for body-blockage studies. The same geometry covers 5G and mmWave certification work.

### Method 1: the Bio Model dialog

Open Import/Export > Bio Models... in the Modeling tab. In the Import Bio Model dialog, choose CAD/VBA as the import option and Hand Phantom from the model list. Pick the hand type, the orientation and the alignment option, then click OK.

![Figure 2 — Import/Export > Bio Models... opens the Import Bio Model dialog](images/02.webp)

![Figure 3 — CAD/VBA and Hand Phantom selected in the Import Bio Model dialog](images/03.webp)

![Figure 4 — The Import Hand Phantom dialog with the hand type, posable option, orientation and WCS alignment](images/04.webp)

### Method 2: the macro

Run Macros > Bio Extension 4.x > Hand Phantom. The same Import Hand Phantom dialog opens with the same options. This path is quicker when a phone model is already open in the project.

![Figure 5 — The Hand Phantom macro under Bio Extension 4.5](images/05.webp)

![Figure 6 — The Import Hand Phantom dialog from the macro path](images/06.webp)

### The hand types

Table 1 lists the eight options in the dialog. The examples in Figures 7 and 8 show each grip on a left hand.

Table 1: Import Hand Phantom options.

| Option | Affected area | Typical use | Positioning | Posable |
|---|---|---|---|---|
| Forearm | / | Used together with the hand models | WCS alignment | / |
| Fold | Hinge area and fold edges | Cover state | Manual alignment | / |
| Narrow | Frame and corner antennas | Phone in hand, in use | Manual alignment | / |
| Monoblock | Middle frame and waist antenna | Phone in hand, in use | Positioned by WCS | Yes |
| PDA | Bottom and lower back | PDA one-handed grip; half-open foldable state | Positioned by WCS | Yes |
| Wide Grip | Sides and back | Held to the ear during a call | Positioned by WCS | Yes |
| Landscape Grip | Top and/or bottom | Landscape grip (gaming) | Positioned by WCS | Yes |
| Generic | Custom | All angle parameters defined by the user | Positioned by WCS | Yes |

![Figure 7 — The option table with examples for the Fold, Narrow, Monoblock, PDA and Wide Grip grips](images/07.webp)

![Figure 8 — The option table with left-hand examples for Landscape Grip and Generic](images/08.webp)

Three points from the test plan matter when you choose a grip:

- CTIA Test Plan v3.7.1 makes Wide Grip and Narrow mandatory. The other grips are selected according to the device form factor. In 5G, Narrow carries significantly more weight because mmWave links are extremely sensitive to blockage.
- Every model supports WCS alignment and manual move. The automatic option lets the fingers adapt to the phone model and close around it.
- PDA (personal digital assistant) and PAD (tablet) are different device concepts. A small tablet and a PDA are close in shape, so a PDA grip is a reasonable stand-in for a small PAD.

## Static hand phantoms

Static models are import-only. CST adds them to the open project as a sub-project and assigns the standard material properties. The fingers cannot be re-angled, and the phone has to be aligned by hand. The alignment spacers carry a material with Epsilon 1 and Mu 1, so they behave like a vacuum.

![Figure 9 — The imported static hand model; the spacer part uses Epsilon 1 and Mu 1](images/09.webp)

The five static grips are Wide Grip, PDA, Monoblock, Fold and Narrow. Table 1 above lists the affected area and typical use for each.

## Posable hand phantoms

Wide Grip, PDA and Monoblock also come as posable models. CST supplies a VBA macro for each, in left- and right-hand versions. The macro creates one parameter per finger. A positive angle opens the hand; the hand closes automatically until every finger touches the phone.

### Place the WCS

1. Put the local working coordinate system at the bottom corner of the phone. The left hand uses the lower-left corner; the right hand uses the lower-right corner.
2. Point the u axis along the width of the phone, toward its right side. This is the same for both hands.
3. Point the v axis toward the top of the phone.
4. Point the w axis from the back of the phone to the front, toward the user's head.
5. Select the phone parts the hand should touch. Usually this is the frame or the housing.
6. Run Macros > Bio Extension 4.x > Hand Phantom.

![Figure 10 — WCS orientation at the bottom-right corner of the phone: u to the right, v up, w toward the front](images/10.webp)

### Try it on the Dummy Phone 72mm

1. Open File > Component Library and search for dummy.
2. Open the Dummy Phone 72mm project.
3. In the navigation tree, select Components > Phone.
4. Run Macros > Bio Extension 4.x > Hand Phantom.
5. Choose Wide Grip, tick Posable / auto grip, and select Left or Right. The hand loads and grips the phone.
6. Open Parameter List to see and edit the finger angles.

![Figure 11 — Searching for "dummy" in the component library](images/11.webp)

![Figure 12 — The Dummy Phone 72mm project already has a WCS; select Components > Phone](images/12.webp)

![Figure 13 — Running the Hand Phantom macro](images/13.webp)

![Figure 14 — Choosing Wide Grip, Posable / auto grip and the right hand](images/14.webp)

![Figure 15 — The hand model after the automatic grip](images/15.webp)

![Figure 16 — The Parameter List with one angle per finger](images/16.webp)

### The finger parameters

Table 2 describes the parameters for a left-hand Wide Grip. The right hand follows the same pattern, and so do the PDA and Monoblock grips.

Table 2: Finger parameters.

| Parameter | Description |
|---|---|
| `thumb_left` | Opening angle of the thumb joint. A positive value moves the thumb away from the phone surface. |
| `index_finger_left` | Opening angle of the index finger. Use it to adjust the contact gap between the finger and the side or screen. |
| `middle_finger_left` | Curl of the middle finger. A larger angle reduces the contact pressure on the back of the phone. |
| `ring_finger_left` | Posture of the ring finger. It works with the index finger to keep the grip stable. |
| `little_finger_left` | Support angle of the little finger. The little finger sits at the bottom of the grip, so its angle is usually the largest because it carries the weight. |

![Figure 17 — Finger parameter effects at -10 degrees and 30 degrees](images/17.webp)

Parameter names follow `<finger>_left` or `<finger>_right`, so `thumb_left` is the left thumb.

Angles are in degrees. A positive value opens the finger, moving it away from the phone. A negative value closes it, moving it toward the phone.

After an edit, click Parametric Update or press F7. The model does not rebuild by itself.

![Figure 18 — The Parametric Update prompt after a parameter edit](images/18.webp)

![Figure 19 — With thumb_left at 30, the thumb lifts away from the phone](images/19.webp)

## Landscape grip and the generic model

Both handle situations the fixed poses do not. Table 1 lists them under Landscape Grip and Generic.

Generic:

- Available from the component library or from Macros > Bio Extension 4.x > Hand Phantom, in Bio Extension 4.3 and later.
- Built to the CTIA OTA dimensions. Every angle is adjustable in Parameter List.

Landscape Grip:

- Offered as an auto-grip type in the macro dialog.
- The Dummy Phone 72mm project contains a left-hand landscape WCS example.
- For the right hand in landscape, use the same WCS as the portrait orientation.

A two-handed grip is a mirrored copy of the single-hand model.

![Figure 20 — Running the Hand Phantom macro](images/20.webp)

![Figure 21 — Choosing Landscape Grip and the left hand](images/21.webp)

![Figure 22 — Left-hand landscape grip](images/22.webp)

![Figure 23 — Right-hand landscape grip](images/23.webp)

![Figure 24 — Two-handed landscape grip, produced by mirroring](images/24.webp)

## Summary

- CTIA hand phantoms can be added through the Bio Model import wizard or through the Bio Extension macro. Both reach the same Import Hand Phantom dialog.
- Static models import with fixed fingers. Posable models expose one angle parameter per finger, which you can edit in Parameter List.
- The Dummy Phone 72mm project is the quickest way to see the difference. It already has the WCS and a phone to grip.

---

{{< zsxq-cta bullets="Complete case walkthroughs with the model files I used|Step-by-step material and mesh setup for realistic biological models|The exact parameters that made the result converge|Ready-to-run project files, so you can skip the setup phase" >}}
