---
date: 2024-06-13
draft: false
title: "Automating CST with Python, Part 5: External Post-Processing"
cover:
  image: "images/10.webp"
  alt: "Electric field phase distribution processed outside CST"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Python
  - HDF5
  - Post-Processing
summary: "CST writes field monitor results to HDF5, and h5py, numpy and matplotlib handle the analysis after CST is closed. The example reads an E-field dataset and plots absolute field values at 0 and 90 degrees phase."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485154&idx=1&sn=3dfdbba9d096d53beef4bf7d01907748)

## Introduction

Simulation produces more data than one plot can show. CST can write field results to HDF5, and Python can process that file after CST is closed. This part exports an E-field monitor result, reads it with `h5py`, and plots two phase cuts with `matplotlib`.

CST Studio Suite supports HDF5 export (`.h5`). CST Studio Suite 2024 also updated the CST Python Libraries. The scientific Python stack (`h5py`, `numpy`, `matplotlib`) handles the rest: reading datasets, computing field magnitudes and drawing the result.

HDF5 export and `cst.results` solve different problems. `cst.results` provides access to 0D/1D results of a cst file, which is the right route for S-parameters and other curves. HDF5 export writes the field data itself to disk, which is the right route for heavy processing after CST is closed.

## Why use Python when CST already has post-processing

CST Studio Suite handles most post-processing inside the interface. External processing becomes useful when the analysis is custom: a different normalization, a batch over many files, or a plot the built-in templates do not produce.

Python adds the libraries and the freedom to define that analysis. The same route also feeds machine learning pipelines, which expect arrays rather than screenshots.

![Meme comparing CST, CST plus Python, and CST plus Python plus AI as progressively stronger versions of the same character](images/02.webp)

## Preparing the export

The workflow has three steps: export the field result to HDF5, process the data in Python, and plot it. The model is the T-Splitter waveguide.

### Running the simulation

Open CST Studio Suite, load the test project and run the solver. Wait for the run to finish.

![T-Splitter waveguide test model in CST](images/03.webp)

### Exporting the field result inside CST

The target is the `e-field(f=9)` monitor result. CST can export it with a post-processing template:

- Select `2D/3D Results > E-Field > e-field (f=9) [1]` in the Navigation Tree.
- In the Post-Processing tab, click Result Templates in the Tools group.
- In the dialog, select `2D and 3D Field Results > Export 3D Field Result`.
- Click Browse Results and select the target frequency result, `E-field > e-field (f=9) [1]`.
- Set Step-size to 1 for better resolution in this example.
- Make sure the file type is HDF5.
- Click OK.

![Template Based Post-Processing: 2D and 3D Field Results with Export 3D Field Result](images/04.webp)

After OK, select the post-processing task and click Evaluate to start the export.

![Post-processing task selected in the Template Based Post-Processing dialog](images/05.webp)

The Python interface can run the same export:

```python
ascii_export = prj_3d.ASCIIExport
prj_3d.SelectTreeItem(r"2D/3D Results\E-Field\e-field (f=9) [1]")

ascii_export.Reset()
ascii_export.SetfileType ("hdf5")
ascii_export.FileName(tmp + r"\e-field (f=9) [1].h5")
ascii_export.Mode("FixedWidth")
ascii_export.Step(1)
ascii_export.Execute()
```

The message window shows where the file was written.

![Message window with the path of the exported HDF5 file](images/06.webp)

### Saving and closing CST

With the HDF5 file on disk, the rest of the work no longer needs CST. Save the project and close CST Studio Suite.

## Writing the post-processing script

The script reads the exported E-field data, computes the field magnitude at 0 and 90 degrees phase, and prepares the arrays for plotting. Adapt the same structure to other monitors and other quantities.

### Reading the HDF5 file

#### Importing the libraries and opening the file

```python
import h5py
import numpy as np
import tempfile
import matplotlib.pyplot as plt

tmp = tempfile.gettempdir()
file_name = tmp + r"\e-field (f=9) [1].h5"

f = h5py.File(file_name, 'r')
```

#### Inspecting the file structure

List the datasets to see how the file is organized.

```python
list(f.keys())
```

![HDF5 datasets and their shapes: E-Field, Mesh line x, Mesh line y, Mesh line z](images/07.webp)

The output shows four datasets. `E-Field` has shape (81, 21, 81) with a compound type. `Mesh line x`, `Mesh line y` and `Mesh line z` store the grid coordinates with 81, 21 and 81 points.

### Simple data processing

#### Creating the arrays

Get the mesh lines first. `meshX`, `meshY` and `meshZ` hold the grid positions in each direction.

```python
dset = f['E-Field']
meshX = np.asarray(f['Mesh line x'])
meshY = np.asarray(f['Mesh line y'])
meshZ = np.asarray(f['Mesh line z'])
```

#### Inspecting the field data

The dataset stores real and imaginary parts for each component.

```python
dset.dtype
```

![dtype of the E-Field dataset: x, y and z components, each with re and im float32 fields](images/08.webp)

Combine the parts into complex arrays: `Ex`, `Ey` and `Ez`.

```python
Ex = (dset['x']['re']+1j*dset['x']['im'])
Ey = (dset['y']['re']+1j*dset['y']['im'])
Ez = (dset['z']['re']+1j*dset['z']['im'])
```

#### Computing the 0 and 90 degree phase results

Take the slice at index 11 on the Y axis, which corresponds to y = 5.5. Compute the absolute field strength at 0 and 90 degrees phase.

```python
E_0_abs = np.sqrt(Ex[:,11,:].real**2 + Ey[:,11,:].real**2 + Ez[:,11,:].real**2)
E_90_abs = np.sqrt((Ex[:,11,:]*1j).real**2 + (Ey[:,11,:]*1j).real**2 + (Ez[:,11,:]*1j).real**2)
```

At 0 degrees, the field is the real part. At 90 degrees, multiplying by `1j` rotates the complex field by a quarter turn. The real part of that product is the field at that phase.

## Showing the results

Plot the two cuts with matplotlib.

```python
title_0 = f"View of absolute field values for phase zero at y = {meshY[11]:.3f}"
title_90 = f"View of absolute field values for phase 90 at y = {meshY[11]:.3f}"

%matplotlib inline
plt.figure(figsize=(8,7))
plt.imshow(E_0_abs, extent=[meshX[0], meshX[-1], meshZ[0], meshZ[-1]], origin='lower',
           cmap='jet', aspect='equal', interpolation="bicubic")
plt.colorbar()
plt.title(title_0)

plt.figure(figsize=(8,7))
plt.imshow(E_90_abs, extent=[meshX[0], meshX[-1], meshZ[0], meshZ[-1]], origin='lower',
           cmap='jet', aspect='equal', interpolation="bicubic")
plt.colorbar()
plt.title(title_90)
```

![Absolute E-field at 0 degrees phase on the y = 5.5 plane](images/09.webp)

![Absolute E-field at 90 degrees phase on the y = 5.5 plane](images/10.webp)

The two plots show how the field distribution changes between the two phases. The point is the handoff from CST to Python, and the analysis can grow from here.

In a real project, the script follows the engineering question: another monitor, another plane, another derived quantity. The handoff stays the same. CST supplies the field data, Python supplies the processing.

## Summary

- Set an appropriate Step-size during export. Step 1 gives the resolution used here.
- When opening the HDF5 file, use a relative or absolute path as needed.
- Write the processing script around the engineering question. The example covers one monitor and two phase cuts.

---

{{< zsxq-cta bullets="Working Python scripts for every step of the CST workflow|The parameter sweep and optimization recipes I actually use|Error messages I have hit, and what each one really meant|The full project files, so you can run them instead of rebuilding them" >}}
