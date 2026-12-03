---
date: 2024-07-29
draft: false
title: "CST Post-Processing: Adding Reference Lines to 1D Results"
cover:
  image: "images/01.webp"
  alt: "Conducted emission plot with CISPR 25 Class 1 limit lines"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Post-Processing
  - EMC Standards
  - Reference Lines
summary: "Two methods add reference lines to CST 1D results: the built-in EMI Standard Limit Lines macro for EMC standards, and manual import of an ASCII curve. The examples cover VSWR, S-parameters in dB and S-parameter phase, including the data type mismatch that hides a line."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485156&idx=1&sn=e137ddfbd58746514a3684ebdb7875e7)

![Conducted emission plot with CISPR 25 Class 1 limit lines](images/01.webp)

## Introduction

CST Studio Suite is a standard tool for electromagnetic simulation. Its post-processing features decide how much you can read out of a result. A 1D curve becomes easier to interpret when the relevant limit or reference line sits next to it.

Two routes add such a line: the built-in EMC standard macro, and a manual import of your own curve.

## Method 1: Import an EMC standard

The first method uses a built-in macro to select or import a standard file.

CST ships post-processing templates for common EMC test standards (Figure 1.1). In the Post-Processing ribbon, open EMC Workflow and choose EMI Standard Limit Lines.

![Figure 1.1 — EMI Standard Limit Lines in the EMC Workflow menu](images/02.webp)

#### Selecting a standard

The dialog lists EMC standards in the EMC Standard drop-down (Figure 1.2). The entries cover common tests such as CISPR 25, FCC 15b, CISPR 32, CISPR 11 and MIL-STD-461G.

![Figure 1.2 — EMC standard selection list](images/03.webp)

Click OK to see the limit range for the selected standard (Figure 1.3).

![Figure 1.3 — Preview of the limit lines for the selected standard](images/04.webp)

The macro creates a folder under 1D Results and fills it with reference data files that describe the standard. Copy your simulation result into that folder, then click the folder to display every curve it contains. The comparison becomes a visual check: is the result above or below the limit?

#### Importing a standard or your own data

If the required standard is not in the list, the same macro accepts a local EMC standard file, or a reference line you write yourself (Figure 1.4). Check User defined standard to enable the fields below, then click Load file and select your data file.

![Figure 1.4 — User defined standard and Load file options](images/05.webp)

The Example format button at the bottom right shows the required file format (Figure 1.5). Use Copy to clipboard to move the template into a text editor.

![Figure 1.5 — Example format for the limit line file](images/06.webp)

After loading the file, select the matching unit under Limit unit (A, V, A/m or V/m). CST then draws the reference line. The result looks like Figure 1.3.

## Method 2: Write the reference line yourself

The second method imports an external result file into the 1D Results folder and displays it with the simulation result. You can write the reference line to match any target.

CST picks the plot type from the data type selected at import, and shows it in the Plot Type group of the 1D Plot ribbon.

![Figure 2.1(a) — Plot Type options for 1D results](images/07.webp)

![Figure 2.1(b) — Data Format selection when importing a file](images/08.webp)

Linear and dB are set at import and cannot be switched later in Plot Type. Decide the data format before you import the reference line.

### 2a. Linear targets (VSWR)

This example adds a reference line to a VSWR result. The steps are: write the reference line, import it into the result folder, and select the matching plot type.

#### Defining the reference line

The target result is VSWR (Figure 2.2). Add a line at y = 2 across 5.6 to 5.7 GHz. The Plot Type in the top left shows that the result is linear.

![Figure 2.2 — VSWR result before adding the reference line](images/09.webp)

The data file is simple: first column for x, second column for y. Spaces, tabs or commas separate the values (Figure 2.3).

![Figure 2.3 — Key points of the reference line file](images/10.webp)

#### Importing the reference line

Create a new folder under 1D Results, for example compare-VSWR in Figure 2.4, and copy the original result into it.

Right-click the folder and choose Import Result Curve From ASCII File... to load the reference line (Figure 2.4).

![Figure 2.4 — Import Result Curve From ASCII File in the folder context menu](images/11.webp)

Select the file and choose the data type under Data Format (Figure 2.5).

![Figure 2.5 — File and data type selection](images/12.webp)

Real is selected by default. For a linear result, Real and Magnitude both work. Click Open to finish the import.

#### Displaying the result

Rename the imported curve from Import1 to VSWR-Reference1. Click the folder to show all curves inside it and compare the simulation result with the line (Figure 2.6).

![Figure 2.6 — VSWR result with a single-segment reference line](images/13.webp)

### 2b. Logarithmic targets (S-parameters in dB)

Results imported into CST default to Real. For a dB comparison, select the matching data type during import.

#### Defining the reference line

The target result is an S-parameter plotted in dB (Figure 2.7).

![Figure 2.7 — S-parameter result in dB before adding the reference line](images/14.webp)

The file format is the same. For a line at -5 dB across 5.5 to 6 GHz, write -5 in the second column for the key points (Figure 2.8) and save the file.

![Figure 2.8 — Key points for the dB reference line](images/15.webp)

#### Importing the reference line

The data type at import is what maps the second column to dB. Create a folder under 1D Results, import the S-parameter result you want to compare, then right-click the folder and choose Import Result Curve From ASCII File... (Figure 2.9).

![Figure 2.9 — Import Result Curve From ASCII File for the dB folder](images/16.webp)

Select the file and choose Magnitude dB under Data Format, then click Open (Figure 2.10).

![Figure 2.10 — Selecting Magnitude dB as the data format](images/17.webp)

#### Displaying the result

Rename Import1 to SP-Reference1. Click the folder to compare the curves (Figure 2.11).

![Figure 2.11 — S-parameter result with the -5 dB reference line](images/18.webp)

### 2c. S-parameter phase

Phase works the same way: define the range, write the curve, import it with the matching data type, and select the plot type.

#### Defining the reference curve

Plot the S-parameter as Phase and add a line at -135 across 8.6 to 9.6 GHz (Figure 2.12).

![Figure 2.12 — S-parameter phase result before adding the reference line](images/19.webp)

Write the key points for that range (Figure 2.13).

![Figure 2.13 — Key points for the phase reference line](images/20.webp)

#### Importing the reference curve

Create another folder under 1D Results and import the S-parameter result. A separate folder keeps the phase comparison apart from the Magnitude dB case above.

Right-click the folder and choose Import Result Curve From ASCII File... (Figure 2.14).

![Figure 2.14 — Import Result Curve From ASCII File for the phase folder](images/21.webp)

![Figure 2.15 — File selection with Phase as the data format](images/22.webp)

#### Displaying the result

Rename Import1 to SP-Phase_Reference. In Plot Type, select Phase to switch the plot to phase (Figure 2.16).

![Figure 2.16 — Plot Type set to Phase](images/23.webp)

Click the folder to compare the result with the reference line (Figure 2.17).

![Figure 2.17 — S-parameter phase result with the -135 degree reference line](images/24.webp)

## Extension: changing the data type of a result

Source data and reference line must share a data type. You can change either side to match the other.

If you import a reference line as Real or Magnitude into a dB S-parameter plot, the line will not appear. Open the folder in the Navigation Tree to show all curves. The reference line SP-Reference2, imported as Magnitude, is missing from the dB plot (Figure 3.1) because its data type does not match the S-parameter type (Magnitude dB).

![Figure 3.1 — Reference line imported as Magnitude is not shown in the dB plot](images/25.webp)

The fix is to convert the original result from 1DC to 1D so it matches the reference line.

Open the Post-Processing ribbon and click Result Templates (Figure 3.2). In the Template Based Post-Processing dialog, select the template (Figure 3.3) and apply the conversion your case needs.

![Figure 3.2 — Result Templates button in the Post-Processing ribbon](images/26.webp)

![Figure 3.3 — Template Based Post-Processing dialog](images/27.webp)

## Summary

- CST includes reference ranges for many EMC standards. Open them through EMC Workflow > EMI Standard Limit Lines.
- For manual reference lines, write the key points, import them with Import Result Curve From ASCII File..., and select the data type that matches the original result. Only matching types share a plot window.
- If the types differ, convert the result with a post-processing template. The curves appear together only when the data types match.

---

{{< zsxq-cta bullets="Post-processing recipes for 1D results, field monitors and exported data|Standard-limit import workflows for EMC comparison|The parameter sweeps I run before trusting a result|The full project files, so you can run them instead of rebuilding them" >}}
