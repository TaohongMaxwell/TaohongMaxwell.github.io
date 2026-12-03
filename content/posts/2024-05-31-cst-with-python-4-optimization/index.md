---
date: 2024-05-31
draft: false
title: "Automating CST with Python, Part 4: Optimizing a Simulation"
cover:
  image: "images/10.webp"
  alt: "S-parameter response before and after optimization"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Python
  - Simulation Optimization
  - scipy
summary: "A scipy optimization loop drives CST Studio Suite through a Python objective function, adjusting the probe offset and returning S11 at 9 GHz until the reflection drops below -30 dB. The CST optimization module is not used."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485132&idx=1&sn=85b757aed33787abdabaa7496caab8d4)

## Introduction

Optimization is repetitive by nature. Change a parameter, run the solver, read the result, choose the next value, repeat. A script handles this loop without fatigue, and Python gives you control over the strategy behind it.

CST Studio Suite exposes a Python interface, and CST Studio Suite 2024 brought updates to the CST Python Libraries. This part connects Jupyter Notebook to CST and runs an optimization entirely from Python. The model is the T-Splitter waveguide.

## Why use Python when CST already has an optimizer

CST Studio Suite ships with a capable optimizer. For most electromagnetic problems it is enough, and there is no reason to rebuild it.

The case for Python starts when the strategy itself has to change. You may need a custom search order, a cost function built from several results, or an algorithm your team already trusts. The Python interface lets you put those into the loop. It also gives you a route to AI models and learned surrogates, which mostly live in Python.

![Meme frame used as an opening joke about high-speed machinery and automation](images/02.webp)

The goal is not to replace the built-in optimizer. It is to keep the workflow open when the built-in one does not fit the problem.

![Meme comparing CST, CST plus Python, and CST plus Python plus AI as progressively stronger versions of the same character](images/03.webp)

## Preparing the model and the Python environment

### The model

The demo uses the T-Splitter waveguide. In a T-shaped waveguide, the metal structure in the middle is usually called the probe. It couples energy from the main waveguide into the branch, or from the branch back into the main guide.

Moving the probe changes the field distribution inside the waveguide. The `offset` parameter sets the probe position. Optimization means adjusting `offset` until the simulation result matches the target.

![T-Splitter waveguide model with the probe at the junction](images/04.webp)

### Path and parameter settings

The demo reuses the project from the Python automation work: `CST_TEST.cst` in `C:\Users\<Users>\AppData\Local\Temp`.

Close the project before loading libraries, to avoid access conflicts.

#### Closing the project and the window

```python
# Connect to the CST Design Environment
project = cst.interface.DesignEnvironment()

# Close the project and the window
mws_project.close()
project.close()
```

#### Importing the Python libraries

```python
import time
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import minimize
import tempfile
tmp = tempfile.gettempdir()
%matplotlib notebook
```

#### Importing the CST Python libraries

```python
import cst
import cst.interface
import cst.results
print(cst.__file__)
# should print
'<PATH_TO_CST_AMD64>\python_cst_libraries\cst\__init__.py'
```

The printed path should point into the `python_cst_libraries` folder of your CST installation. If it does, the interface is ready.

## The two Python functions

The optimization runs in Python. The CST optimization module takes no part in it. Two functions do the work: `minimize_scalar` from `scipy.optimize` as the optimizer, and a custom `runcst(x)` as the objective function.

The split of duties is simple. The objective function turns one `offset` value into one simulation result. It writes the value into the model, runs CST and returns `S11@9GHz`. The optimizer calls the objective function repeatedly and chooses the next `offset` from the value it gets back. The objective function executes; the optimizer decides.

### How the optimization loop works

| Function or module | Role | Responsibility |
|---|---|---|
| Optimizer (`minimize_scalar`) | Decides | Starts the optimization, judges each result, and passes the next `offset` value to the objective function |
| Objective function (`runcst`) | Executes | Passes `offset` to CST, runs the solver, extracts `S11@9GHz`, and returns it to the optimizer |
| CST solver | Solves | Runs the model for each `offset` value and produces the result |

![Optimization loop: the optimizer sends offset values to the objective function, which drives the CST solver and returns Abs(S11) at 9 GHz](images/05.webp)

The optimizer sits at the top. It sets the task and judges the result. When a result misses the target, it sends a new `offset` value, which means a new simulation. When the result meets the target, it stops sending tasks.

The objective function sits in the middle. It receives each task, passes the value to the solver, extracts `S11@9GHz` from the result, and returns that number.

The solver only computes. It runs one simulation per parameter value. In the diagram, every optimization decision stays inside Python. CST supplies the numerical result and nothing else.

### The objective function

![The objective function bridges the optimizer and the CST solver](images/06.webp)

Define the function that does the work. `runcst(x)` takes the probe offset as its only argument.

The function converts `x` to a float, opens the project, stores the value as `offset`, rebuilds the History List, runs the solver, saves and closes the project, then opens the result and returns `Abs(S11)` at 9 GHz.

#### Defining the objective function

Open a new design environment first.

```python
project = cst.interface.DesignEnvironment()
```

Then define the function.

```python
def runcst(x):
    try:                   # Make sure the input has the right format
        y = float(x)
    except ValueError:     # Return an error if the input is not a float
        return nan
        raise ValueError("The expression entered in function runcst cannot be converted to a float...")
    else:                  # Continue if the conversion succeeds
        print(f'parameter value: {y}')
        CST_file = project.open_project(tmp + r"\CST_TEST.cst")# Open the existing CST project
        CST_file.model3d.StoreDoubleParameter("offset", y)     # Store the float y as the parameter offset
        CST_file.model3d.full_history_rebuild()                # Update the History List so the parameter takes effect
        CST_file.model3d.run_solver()                          # Run the CST solver
        CST_file.save()                                        # Save and close the project
        CST_file.close()
        result_project = cst.results.ProjectFile(tmp + r"\CST_TEST.cst")# Open the results
        s11 = result_project.get_3d().get_result_item(r"1D Results\S-Parameters\S1,1")
        ss = np.asarray([s11.get_xdata() , s11.get_ydata()])
        return np.absolute(ss[1][np.searchsorted(ss[0][:], 9)])# Extract Abs(S11) at 9 GHz and return it
```

A more efficient workflow keeps the project open, changes the parameter, calls `full_history_rebuild()` and reads the result. The function above opens and closes the project on every call instead. That is slower, but it makes each optimization step visible, which is what the demo needs.

Calling the function needs no extra setup. The design environment is already open, and the function handles the project and the result file on its own.

#### Testing the objective function

Run it once with a new `offset` value. The return value is linear `Abs(S11)`, not dB.

```python
runcst(2.3456789)
```

Run it a few more times with different values.

```python
runcst(1.14514)
```

```python
runcst(2.33333)
```

Plot the current result to see where the model starts.

```python
result_project = cst.results.ProjectFile(tmp + r"\CST_TEST.cst")
s11_orig = result_project.get_3d().get_result_item("1D Results\S-Parameters\S1,1")
```

```python
%matplotlib inline
plt.figure(figsize=(9,5))
plt.plot(s11_orig.get_xdata(),20*np.log10(np.absolute(np.asarray(s11_orig.get_ydata()))))
plt.title('S-Parameter MAG ')
plt.ylabel('Mag in dB')
plt.xlabel('Freq. in GHz')
plt.grid(True)
plt.ylim((-40,0))
plt.xlim((8,10))
```

![S11 before optimization, around -20 dB at 9 GHz](images/07.webp)

### The optimizer

![The optimizer drives the objective function and checks convergence](images/08.webp)

The optimizer sets the task and judges the result. When the current `offset` does not meet the target, it passes a new value to the objective function. When the result meets the target, it stops.

For this problem, `minimize_scalar` from `scipy.optimize` handles the search. It works on one variable without constraints, which matches the task: push `S11@9GHz` as low as possible.

#### How minimize_scalar works

`SciPy` is an open-source Python library for scientific computing. Its `scipy.optimize` module covers constrained and unconstrained problems, local and global algorithms. `minimize_scalar` searches for the minimum of a one-variable function. It takes an objective function and returns an `OptimizeResult` object with the optimal value, the function value at that point and a success flag.

#### Parameters of the optimization

The call needs three arguments:

- `runcst`: the function to optimize, which is the objective function defined above.
- `method`: the algorithm, set to `'bounded'` here so the search stays inside a defined range.
- `bounds`: the search interval for `offset`, `(1.8, 3.2)` in this case.

The `scipy.optimize` documentation covers the remaining options.

## Running the optimization

With both functions defined, the optimizer can start calling the objective function.

```python
from scipy.optimize import minimize_scalar
from scipy.optimize import Bounds

res = minimize_scalar(runcst, method='bounded', bounds=(1.8,3.2),options={'xatol': 1e-02, 'maxiter': 15, 'disp': 3})
```

The optimizer calls the objective function several times. Each call opens the project, changes `offset`, runs the solver and returns `offset` and `S11@9GHz`. The log below shows eight evaluations before the search terminates.

![Optimization log: eight solver evaluations, each returning a new offset and Abs(S11) value](images/09.webp)

The optimization core is Python. CST's optimization module takes no part in the decision.

## Checking the results

After the run, read the optimized result and compare it with the starting curve.

```python
result_project = cst.results.ProjectFile(tmp + r"\CST_TEST.cst")
s11 = result_project.get_3d().get_result_item("1D Results\S-Parameters\S1,1")
```

```python
%matplotlib inline
plt.figure(figsize=(9,5))
plt.plot(s11.get_xdata(),20*np.log10(np.absolute(np.asarray(s11.get_ydata()))),label='Optimized')
plt.plot(s11_orig.get_xdata(),20*np.log10(np.absolute(np.asarray(s11_orig.get_ydata()))),label='Original')
plt.title('S-Parameter MAG ')
plt.ylabel('Mag in dB')
plt.xlabel('Freq. in GHz')
plt.legend(loc='lower right')
plt.grid(True)
plt.ylim((-45,-10))
plt.xlim((8,10))
```

![S11 before and after optimization: the optimized curve reaches about -40 dB at 9 GHz](images/10.webp)

The optimized curve reaches about -40 dB at 9 GHz. The reflection coefficient is now well below -30 dB at the design frequency, and the improvement is visible across the 8 to 10 GHz window.

For a more complex target, edit the objective function, choose a different optimization algorithm, or write a dedicated optimizer. The loop stays the same.

## Summary

- Python lets you combine CST with your own optimization logic and with AI models.
- The optimizer calls the objective function repeatedly, and the objective function changes `offset` and returns `S11@9GHz`.
- The demo opens and closes the project on every call for visibility. A production script should keep the project open, change the parameter, call `full_history_rebuild()` and read the result.
- The optimization runs in Python. CST's optimization module does not take part.

---

{{< zsxq-cta bullets="Working Python scripts for every step of the CST workflow|The parameter sweep and optimization recipes I actually use|Error messages I have hit, and what each one really meant|The full project files, so you can run them instead of rebuilding them" >}}
