---
date: 2025-07-29
draft: false
title: "Bio-EM Simulation in CST, Part 1: Building a Generic Voxel Model by Hand"
cover:
  image: "images/03.webp"
  alt: "Voxel grid laid out as numbered cells"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Voxel Model
  - Bio-EM
  - MRI
  - Materials
summary: "A step-by-step guide to building a CST voxel model by hand: the material list, the material property file, the .vox info file, the numbering order, and the import steps."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s/7Os8bkD7PVrXzHTGqKuBSQ)

## Introduction

A voxel model turns an object into a grid of cubic cells, and every cell carries its own material properties, such as permittivity and conductivity. In life-science simulation this is how a CT or MRI scan becomes something a solver can use: each voxel maps to a tissue type, and the tissue type maps to a set of dielectric and thermal parameters.

CST ships a library of human body models, but the library cannot cover everything. You may need a high-resolution anatomical model of your own, a segmentation algorithm to test, a non-standard morphology or pathology, or a functional simulation for a specific implant or device. Building the voxel model by hand gives you control over all of it, and the format is simple enough to assemble outside CST.

## Approach

A voxel model in CST is not one file. It is a small set of files that reference each other:

- A `.vox` file in ASCII. This is the master file. It links the material list, the voxel data and, optionally, the preview bitmaps.
- A material list in ASCII, with the `.txt` extension. It defines every material and its parameters.
- A material property file, `.txt` for ASCII or `.lat` for binary. It stores one material number per voxel.
- A preview bitmap, `.bmp`, optional.

The example here is a small block of human tissue, sized so the numbers can be checked by hand. The same structure scales to a full anatomical model.

![Figure 1 — A small voxel block and its tissue materials in the navigation tree](images/01.webp)

### The three steps

1. Build the material library. Decide which tissues the model contains and write their parameters into the material list.
2. Define the voxel material. Number every voxel and assign a material from the library.
3. Generate the voxel model. Use a `.vox` file to link the material library, the material property file and the image files.

### The files you need

1. `.vox` file, ASCII.
2. Material list, `.txt`, ASCII.
3. Material properties, `.txt` or `.lat`, ASCII or binary.
4. Preview image, `.bmp`, optional.

## Workflow

### 1. Create the material list

The material list describes every material in the model: name, number and parameters. The file name is free. Store it as ASCII with the `.txt` extension.

Material numbers must be integers no larger than 255. Vacuum is conventionally number 0.

The example file also carries the thermal columns used by the bioheat solver: heat capacity, blood flow and metabolic rate.

![Figure 2 — The material list in a text editor, with material number, permittivity, permeability, conductivity, density and the thermal columns](images/02.webp)

### 2. Create the material property file

The material property file is one long sequence of integer material numbers, one per voxel. The file name is free. Use `.txt` for ASCII or `.lat` for binary. Build the model as text first and convert it when the grid gets large. Binary is the better choice for a full anatomical model.

The minimum number of values is nx × ny × nz. A 3 × 4 × 2 model needs at least 24 values. The values run through the grid in linear order. Each one is a material number from the material list. Filling starts at the left-front-top voxel, position 1, and follows the order in the figure.

![Figure 3 — Numbering order in a 3 × 4 × 2 voxel block and the matching values in rawDetails.txt](images/03.webp)

### 3. Create the `.vox` file

The `.vox` file is the master file. It points to the material list and the voxel data file. Every key is documented in CST's online help under Voxel Data Info File.

![Figure 4 — The Voxel Data Info File page in CST's online help](images/04.webp)

The file for this example:

```
[Version]
1.0

[Material]
//f [MHz]    filename
100    MSMaterial.txt

[Background]
16

[Voxel]
//type    nx    ny    nz    dx[mm]    dy[mm]    dz[mm]    offset    filename
char    3    4    2    8    8    8    0    rawDetails.txt

[Bitmap]
front    MSFront.bmp
side    MSSide.bmp

[WCS]
```

![Figure 5 — The same .vox file in a text editor, with the key values highlighted](images/05.webp)

From top to bottom:

- `[Material]`: the material list file name and the frequency in MHz.
- `[Background]`: the material number used for the background. It must be defined in the material list. The example uses 16, the number for air.
- `[Voxel]`: one row per data set.
  - `[nx/ny/nz]`: the number of voxels in X, Y and Z.
  - `[dx/dy/dz]`: the size of one voxel in each direction.
  - `[offset]`: 0 unless the `.lat` file has a header. The value is the header size in bytes.
  - `[filename]`: the material property file. It can be `.txt` or `.lat`.
- `[Bitmap]`: the images used to display the model during import.
- `[Version]` and `[WCS]`: the info file version and optional working coordinate systems. The example leaves `[WCS]` empty.

### 4. Import the model

With the `.vox` file in place, import it into CST.

1. Open Import/Export > Bio Models...
2. In the Import Bio Model dialog, click Other..., select `<Current Directory>` and click OK.
3. In Voxel Model Selection, select the `.vox` file and open it.
4. Check the preview. The Tissues... button opens the material table read from the material list.
5. Click OK to finish the import.

![Figure 6 — Import/Export > Bio Models...](images/06.webp)

![Figure 7 — Choosing the Current Directory entry in the model selection dialog](images/07.webp)

![Figure 8 — Selecting OwnVoxel.vox in Voxel Model Selection](images/08.webp)

![Figure 9 — The preview and the material properties read from MSMaterial.txt](images/09.webp)

![Figure 10 — The imported voxel model](images/10.webp)

## Summary

- A voxel model is a material list, a material property file and a `.vox` info file that links them. A bitmap is optional.
- The material property file needs nx × ny × nz values, starting at the left-front-top voxel and following the order shown above. A wrong start or order scrambles the anatomy.
- The format is not limited to biological tissue. The same structure works for any non-uniform medium, including composite materials.

---

{{< zsxq-cta bullets="Complete case walkthroughs with the model files I used|Step-by-step material and mesh setup for realistic biological models|The exact parameters that made the result converge|Ready-to-run project files, so you can skip the setup phase" >}}
