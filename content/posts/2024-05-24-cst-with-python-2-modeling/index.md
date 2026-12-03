---
date: 2024-05-24
draft: false
title: "Automating CST with Python, Part 2: Driving the Model from Python"
cover:
  image: "images/03.webp"
  alt: "The T-Splitter waveguide model in CST Microwave Studio"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Python
  - Simulation Automation
  - Modeling
summary: "How to build the T-Splitter waveguide model in CST from Python: why the geometry goes in as a VBA string, how add_to_history writes the whole block into the History List, and what the offset parameter does."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485128&idx=1&sn=fd13c1aad486774ae6507020568eb768)

## Background

A waveguide model in the GUI is a sequence of clicks. Brick, pick face, align WCS, brick, port, boundary, material, boolean add, cylinder. The sequence is long enough that repeating it by hand for every variant invites mistakes, and the model that comes out is hard to compare against the last one.

CST supports Python and VBA, and Python can call wrapped VBA commands. The full scripting surface stays available from Python, including the parts that have no native Python method yet.

The approach in this walkthrough is a VBA string. The whole model, from the frequency range and the field monitor to the ports and the probe cylinder, is written as one command list. Python hands that list to the History List with `add_to_history`.

The detour has a reason. Commands sent through the Python interface do not all become part of the project, and a later update to the history list would skip them. A VBA block stored in the History List is part of the model. The project can rebuild itself from its own history, without the Python session that created it.

## Before you start

The script needs a Python environment that can `import cst`, and a CST project you can write to. If you kept the notebook and the project from the environment setup, open both and continue from the first cell below.

If you no longer have that project, the cells below rebuild the starting point.

### Open the test notebook and load the libraries

In cmd, all lowercase:

```bash
jupyter notebook
```

Open the test notebook and run the general imports. If a module is missing, install it with `pip` and rerun until the cell passes.

```python
import time
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import minimize
import tempfile

tmp = tempfile.gettempdir()
%matplotlib notebook
```

Then load the CST Python Libraries:

```python
# cst related imports
import cst
import cst.interface
import cst.results

print(cst.__file__) 
# should print '<PATH_TO_CST_AMD64>\python_cst_libraries\cst\__init__.py'
```

If the cell prints the library path, the interpreter can see CST.

### Start CST and create the project

Open the connection:

```python
project = cst.interface.DesignEnvironment()
```

CST opens in Quiet/Scripting mode; click `Switch to Interactive Mode` in the dialog. Then create and activate an empty CST Microwave Studio project:

```python
mws_project = project.new_mws()
```

```python
mws_project.activate()
```

Save it to the current user's `TEMP` folder, `C:\Users\<Users>\AppData\Local\Temp`:

```python
mws_project.save(tmp+"\CST_TEST.cst")
```

If the save reports that the file already exists, an earlier run left a file there. Rename the project, delete the old file, or save somewhere else.

![The file already exists message when saving the project](images/01.webp)

### Create the offset parameter

Create the parameter that will move the probe:

```python
mws_project.model3d.StoreDoubleParameter("offset",3)
```

Check the Parameter List in the project.

![The offset parameter in the CST Parameter List](images/02.webp)

## Modeling

### The model

The demo model is a T-Splitter waveguide. In this model, the metal cylinder in the middle of the T-junction is called the probe. It couples energy from the main waveguide into the branch, and from the branch back into the main guide.

Moving the probe changes the field distribution inside the guide. The `offset` parameter sets that position: the cylinder definition ends up with `Xcenter "-10+offset"`. The same parameter comes back in the optimization step later.

![The T-Splitter waveguide model in the CST 3D view](images/03.webp)

### Define the commands in VBA

In the current interface, not every VBA command has a native Python equivalent. Wrapping the VBA in a Python call keeps the whole command set reachable and keeps the sequence in one place.

The next two cells build the command string. The first sets the frequency range, the field monitor and the solver. The second creates the geometry, the ports, the boundary conditions, the background material and the probe.

#### Solver settings

Frequency range 8 to 10 GHz, a field monitor at 9 GHz, the time domain solver (T-Solver).

```python
Full_History = """
'Set Freq
Solver.FrequencyRange 8, 10
"""

Full_History = Full_History + """
'Define Monitor
With Monitor
     .Reset
     .Name "e-field (f=9)"
     .Dimension "Volume"
     .Domain "Frequency"
     .FieldType "Efield"
     .Frequency 9
     .Create
End With
"""

Full_History = Full_History + """
'Define Solver
ChangeSolverType "HF Time Domain"
With Solver
     .CalculationType "TD-S"
     .StimulationPort "1"
     .StimulationMode "1"
     .MeshAdaption False
     .CalculateModesOnly False
     .SParaSymmetry False
     .StoreTDResultsInCache False
     .FullDeembedding False
     .UseDistributedComputing False
End With
"""
```

#### Build the T-Splitter waveguide

```python
Full_History = Full_History + """
'Define Units
With Units
     .Geometry "mm" 
     .Frequency "ghz" 
     .Time "ns" 
End With 

'  set workplane properties

With WCS
     .SetWorkplaneSize "50" 
     .SetWorkplaneRaster "10"
     .SetWorkplaneSnap "TRUE" 
     .SetWorkplaneSnapRaster "5"
End With

'  new component: component1
Component.New "component1" 

'  define brick: component1:solid1
With Brick
     .Reset 
     .Name "solid1" 
     .Component "component1" 
     .Material "Vacuum" 
     .Xrange "-10", "10" 
     .Yrange "0", "10" 
     .Zrange "0", "40" 
     .Create
End With

'  pick face
Pick.PickFaceFromId "component1:solid1", "6" 

'  align wcs with face
WCS.AlignWCSWithSelectedFace 
Pick.PickCenterpointFromId "component1:solid1", "6" 
WCS.AlignWCSWithSelectedPoint 

'  define brick: component1:solid2
With Brick
     .Reset 
     .Name "solid2" 
     .Component "component1" 
     .Material "Vacuum" 
     .Xrange "-5", "5" 
     .Yrange "-10", "10" 
     .Zrange "0", "20" 
     .Create
End With

'  pick face
Pick.PickFaceFromId "component1:solid2", "1" 

'  define port: 1
With Port 
     .Reset 
     .PortNumber "1" 
     .NumberOfModes "1" 
     .AdjustPolarization False 
     .PolarizationAngle "0.0" 
     .ReferencePlaneDistance "0" 
     .TextSize "50" 
     .Coordinates "Picks" 
     .Orientation "xmax" 
     .PortOnBound "True" 
     .ClipPickedPortToBound "False" 
     .Xrange "30", "30" 
     .Yrange "0", "10" 
     .Zrange "10", "30" 
     .Create 
End With 

'  pick face
Pick.PickFaceFromId "component1:solid1", "1" 

'  define port: 2
With Port 
     .Reset 
     .PortNumber "2" 
     .NumberOfModes "1" 
     .AdjustPolarization False 
     .PolarizationAngle "0.0" 
     .ReferencePlaneDistance "0" 
     .TextSize "50" 
     .Coordinates "Picks" 
     .Orientation "zmax" 
     .PortOnBound "True" 
     .ClipPickedPortToBound "False" 
     .Xrange "-10", "10" 
     .Yrange "0", "10" 
     .Zrange "40", "40" 
     .Create 
End With 

'  pick face
Pick.PickFaceFromId "component1:solid1", "2" 

'  define port: 3
With Port 
     .Reset 
     .PortNumber "3" 
     .NumberOfModes "1" 
     .AdjustPolarization False 
     .PolarizationAngle "0.0" 
     .ReferencePlaneDistance "0" 
     .TextSize "50" 
     .Coordinates "Picks" 
     .Orientation "zmin" 
     .PortOnBound "True" 
     .ClipPickedPortToBound "False" 
     .Xrange "-10", "10" 
     .Yrange "0", "10" 
     .Zrange "0", "0" 
     .Create 
End With 

'  define boundaries
With Boundary
     .Xmin "electric" 
     .Xmax "electric" 
     .Ymin "electric" 
     .Ymax "electric" 
     .Zmin "electric" 
     .Zmax "electric" 
     .Xsymmetry "none" 
     .Ysymmetry "electric" 
     .Zsymmetry "none" 
End With

'  define background
With Background 
     .ResetBackground 
     .XminSpace "0.0" 
     .XmaxSpace "0.0" 
     .YminSpace "0.0" 
     .YmaxSpace "0.0" 
     .ZminSpace "0.0" 
     .ZmaxSpace "0.0" 
     .ApplyInAllDirections "False" 
End With 

With Material 
     .Reset 
     .FrqType "all"
     .Type "Pec"
     .MaterialUnit "Frequency", "Hz"
     .MaterialUnit "Geometry", "m"
     .MaterialUnit "Time", "s"
     .MaterialUnit "Temperature", "Kelvin"
     .Epsilon "1.0"
     .Mu "1.0"
     .ReferenceCoordSystem "Global"
     .CoordSystemType "Cartesian"
     .NLAnisotropy "False"
     .NLAStackingFactor "1"
     .NLADirectionX "1"
     .NLADirectionY "0"
     .NLADirectionZ "0"
     .Rho "0.0"
     .ThermalType "Normal"
     .ThermalConductivity "0.0"
     .SpecificHeat "0.0", "J/K/kg"
     .MetabolicRate "0"
     .BloodFlow "0"
     .VoxelConvection "0"
     .MechanicsType "Unused"
     .Colour "0.6", "0.6", "0.6" 
     .Wireframe "False" 
     .Reflection "False" 
     .Allowoutline "True" 
     .Transparentoutline "False" 
     .Transparency "0" 
     .ChangeBackgroundMaterial
End With 

'  activate global coordinates
WCS.ActivateWCS "global"

'  boolean add shapes: component1:solid1, component1:solid2
Solid.Add "component1:solid1", "component1:solid2" 

'  pick face
Pick.PickFaceFromId "component1:solid1", "11" 

'  align wcs with face
WCS.AlignWCSWithSelectedFace 
Pick.PickCenterpointFromId "component1:solid1", "11" 
WCS.AlignWCSWithSelectedPoint 

'  store picked point: 1
Pick.NextPickToDatabase "1" 
Pick.PickEndpointFromId "component1:solid1", "9"


'  define cylinder: component1:solid2
With Cylinder 
     .Reset 
     .Name "solid2" 
     .Component "component1" 
     .Material "PEC" 
     .OuterRadius "1" 
     .InnerRadius "0" 
     .Axis "z" 
     .Zrange "zp(1)", "0" 
     .Xcenter "-10+offset"
     .Ycenter "0" 
     .Segments "0" 
     .Create 
End With 

'  activate global coordinates
WCS.ActivateWCS "global"
"""
```

### Add the commands to the History List

Send the string to CST:

```python
mws_project.model3d.add_to_history ("My_Splitter" , Full_History)
```

`add_to_history` runs the commands and records the block as one named entry, `My_Splitter`, in the History List.

![The T-Splitter waveguide model after add_to_history](images/04.webp)

Check that the geometry is visible, then check the solver and the frequency range.

![Frequency Range Settings showing 8 to 10 GHz](images/05.webp)

The model, the field monitor and the solver are now set.

## Summary

- CST supports Python and VBA, and Python can call wrapped VBA commands, so the full scripting surface stays available.
- Define the model as a VBA string and send it to the History List with `add_to_history`. The model then rebuilds from its own history instead of depending on the Python session that created it.

---

{{< zsxq-cta bullets="Working Python scripts for every step of the CST workflow|The parameter sweep and optimization recipes I actually use|Error messages I have hit, and what each one really meant|The full project files, so you can run them instead of rebuilding them" >}}
