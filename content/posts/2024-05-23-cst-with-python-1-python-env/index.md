---
date: 2024-05-23
draft: false
title: "Automating CST with Python, Part 1: Setting Up the Python Environment"
cover:
  image: "images/01.webp"
  alt: "Python release cycle chart from the Python Developer's Guide"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Python
  - Simulation Automation
  - Environment Setup
summary: "The Python and Jupyter setup that puts CST Studio Suite 2024 under script control: which Python versions CST supports, how to set the environment variables, the Tsinghua pip mirror, and a first cst.interface connection that creates a parameter in a live project."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485126&idx=1&sn=d8b3a4f74268ffba65474fcdb034186e)

## Background

Engineering work is full of repeated actions. A new variant means building the same model again, typing the same frequency range into the same dialog, exporting the same S-parameter plot under a new name. Each pass costs time, and each manual pass is another chance to mistype a number.

A script takes over that part of the work. It also leaves a record. The geometry, the ports, the solver settings and the frequency range are written down as commands you can rerun, read and change one value at a time.

Python is the practical choice for this. It is readable, numpy and matplotlib handle the data and the plots, and CST Studio Suite 2024 ships an updated set of CST Python Libraries. Two modules carry most of the work:

- `cst.interface`, described in the CST documentation as "Allows controlling a running CST Studio Suite."
- `cst.results`, which "Provides access to 0D/1D Results of a cst file."

Jupyter Notebook puts Python in a browser tab: open a notebook, write a cell, press `SHIFT+ENTER`, read the output under the cell.

The setup is ready when one action works: a Python cell creates a parameter called `offset` inside a running CST project. If that parameter shows up in the project's Parameter List, the two programs are talking.

## Test environment

### Install Python

#### Which version

The CST Studio Suite 2024 help pages state support for Python 3.6 through 3.11.

Before installing, check the installed applications list for an existing Python in that range. If there is none, install one.

#### Release status and CST compatibility

The Python Developer's Guide (https://devguide.python.org/versions/#branchstatus) marks 3.8 through 3.11 as security releases when this was written.

I tried 3.11 first. Installing `cst-studio-suite-link` on 3.11 failed intermittently, with an error saying the package requires a Python version below 3.11. So 3.10 or 3.9 is the safer choice, depending on what else is on the machine. The rest of this walkthrough uses 3.10.

![Python release status chart from the CST Studio Suite 2024 help, with Python 3.10 in security status](images/01.webp)

#### Where to download

Python comes from python.org or the Microsoft Store. Either source works. The environment variable step differs.

From python.org:

- Download and run the installer from https://www.Python.org/downloads/.
- During setup, tick `Add Python to PATH`. Without it, `python` will not run from cmd.
- Finish the installer with its defaults.

From the Microsoft Store:

- Open Microsoft Store, search for "Python 3.10", and click Install or Download.
- Windows downloads and installs it in the background.
- Set the environment variables by hand, as described below.

#### Set the environment variables

If you installed from python.org with `Add Python to PATH` ticked, skip this step.

On Windows:

- Right-click This PC (or My Computer) and choose Properties.
- Click Advanced system settings.
- In the System Properties window, click Environment Variables.
- Under System variables, select Path and click Edit.
- Click New, then add the directory below with `<username>` replaced by your Windows user name.

    ```
    C:\Users\<username>\AppData\Local\Packages\PythonSoftwareFoundation.Python.3.10_qbz5n2kfra8p0\LocalCache\local-packages\Python310\Scripts
    ```

- Click OK to save, then OK again to close the remaining windows.
- **You may need to reopen cmd or restart the computer before the change takes effect.**

#### Check the install

Open cmd and type `python`. If Python is installed and on PATH, the prompt answers:

```
Python 3.10.xx ...
Type "help", "copyright", "credits" or "license" for more information.
```

### Install Jupyter

#### Point pip at a mirror

Installing Jupyter from the default index was slow here, around 20 kB/s. Set the Tsinghua mirror first, in an administrator cmd:

```bash
python -m pip install -i https://pypi.tuna.tsinghua.edu.cn/simple --upgrade pip # upgrade pip
pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple # make this the default index
```

The mirror's instructions are at https://mirrors.tuna.tsinghua.edu.cn/help/pypi/.

#### Install Jupyter

```bash
pip install jupyter
```

If the download rate is too slow, or the index cannot be set globally, pass the mirror on the command line:

```bash
pip install -i https://pypi.tuna.tsinghua.edu.cn/simple jupyter
```

The rate went above 10 MB/s with the mirror.

#### Check that Jupyter Notebook starts

In cmd, all lowercase:

```bash
jupyter notebook
```

If it works, two things happen:

- The cmd window prints the startup log.
- The default browser opens the Jupyter Notebook dashboard.

![The Jupyter Notebook dashboard in the browser](images/02.webp)

If it does not start, these are the two failures I ran into:

| Symptom | Cause | Fix |
|---|---|---|
| cmd prints a warning about environment variables | Some installed scripts, such as `qtpy.exe` and `jupyter-console.exe`, were placed in a directory outside the system PATH. | Add that directory to PATH, or run the script by its full path. |
| cmd reports no error, but the browser shows ERR_FILE_NOT_FOUND | Jupyter was not restarted after the PATH change. | Close the browser tab and the command window, then start Jupyter again. If that does not help, restart the computer. |

## Before the test

### Start Jupyter Notebook

In cmd, all lowercase:

```bash
jupyter notebook
```

The dashboard opens in the browser.

### Load the test notebook

In the dashboard's file browser, open the script for the test case. Double-click it, or select it and click `open`.

![Selecting the test notebook in the Jupyter dashboard](images/03.webp)

The notebook opens in a new browser tab.

![The test notebook open in a new tab](images/04.webp)

### Run Python in Jupyter

To see how a notebook runs, start with a small example: a Python cell that estimates pi.

```python
# some python code to calculate pi
import math

pi_estimate = 0.0
terms_in_series = 50

for k in range(terms_in_series):
    pi_estimate += (-1.0/3.0)**k/(2.0*k+1.0)
pi_estimate = math.sqrt(12)*pi_estimate

print("Pi is approximately {0}".format(pi_estimate))
```

Run the cell in two steps:

- Click the cell to select it.
- Press `SHIFT+ENTER`, or click the ▶ button in the toolbar.

The output appears under the cell.

![The pi calculation cell and its output in Jupyter](images/05.webp)

#### Install the libraries you need

Load the general libraries before the CST imports. If a cell fails with a missing module, install it with `pip` and rerun until the cell passes.

```python
import time
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import minimize
import tempfile

tmp = tempfile.gettempdir()
%matplotlib notebook
```

To install a missing library, take the name from the error message and put it where `numpy` is:

```bash
pip install -i https://pypi.tuna.tsinghua.edu.cn/simple numpy
```

#### Check the CST libraries and interfaces

Now load the CST Python Libraries:

```python
# cst related imports
import cst
import cst.interface
import cst.results

print(cst.__file__) 
# should print '<PATH_TO_CST_AMD64>\python_cst_libraries\cst\__init__.py'
```

##### If it works

The cell prints the library path, for example `C:\Program Files (x86)\CST Studio Suite 2020\AMD64\python_cst_libraries\cst\__init__.py`.

![The CST Python library path printed by the notebook](images/06.webp)

A printed path means the interpreter can import the CST Python Libraries directly. The interpreter has a minimal package installed that links to the actual CST Studio Suite installation. The Online Help has an overview.

##### If it fails

If that package is missing, or the `PythonPath` system variable was added or changed (not recommended), put the libraries on the interpreter's path with `sys.path.append`:

```python
import sys
sys.path.append("C:\Program Files (x86)\CST Studio Suite 2022\AMD64\python_cst_libraries")

# cst related imports
import cst
import cst.interface
import cst.results

print(cst.__file__) 
# should print '<PATH_TO_CST_AMD64>\python_cst_libraries\cst\__init__.py'
```

### Call the CST Design Environment

With the libraries in place, open the connection:

```python
project = cst.interface.DesignEnvironment()
```

CST starts in Quiet/Scripting mode, and a dialog says pop up windows are blocked. Click `Switch to Interactive Mode`.

![The CST Studio Suite dialog saying Quiet/Scripting mode is active and pop up windows are blocked, with the Switch to Interactive Mode button](images/07.webp)

#### Create an empty project

```python
mws_project = project.new_mws()
```

![A new empty CST Microwave Studio project](images/08.webp)

```python
mws_project.activate()
```

`activate()` makes the new project the active one.

Before anything else, save the project into the current user's `TEMP` folder, `C:\Users\<Users>\AppData\Local\Temp`:

```python
mws_project.save(tmp+"\CST_TEST.cst")
```

If the save says the file already exists, an earlier run left a file at that path. The command above does not overwrite it.

![The file already exists message when saving the project](images/09.webp)

Rename the project, or delete the old file in Explorer. You can also save to a different folder.

#### Query the solver

As a final communication check, ask for the active 3D solver:

```python
mws_project.model3d.get_active_solver_name()
```

![get_active_solver_name() returning HF Time Domain](images/10.webp)

Change the solver in CST Microwave Studio and run the cell again.

![Changing the active solver to the frequency domain solver in CST](images/11.webp)

![The notebook reporting the frequency domain solver after the change](images/12.webp)

#### Create a parameter

This cell creates or changes a parameter named `offset` in the model:

```python
mws_project.model3d.StoreDoubleParameter("offset",3)
```

Check the Parameter List. The parameter should be there.

![The offset parameter in the CST Parameter List](images/13.webp)

## Summary

- Install a Python version that CST supports, and set the environment variables correctly.
- Point pip at a mirror. The Tsinghua mirror is the one used here.
- If IPython throws warnings or errors during the test, replace `%matplotlib notebook` with `%matplotlib inline`.

---

{{< zsxq-cta bullets="Working Python scripts for every step of the CST workflow|The parameter sweep and optimization recipes I actually use|Error messages I have hit, and what each one really meant|The full project files, so you can run them instead of rebuilding them" >}}
