---
date: 2024-05-27
draft: false
title: "Automating CST with Python, Part 3: Running the Simulation and Plotting Results"
cover:
  image: "images/09.webp"
  alt: "S-parameter magnitude and phase plotted from Python"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - Python
  - Simulation Automation
  - Post-Processing
summary: "How to run a CST simulation from Python and plot the results: run_solver, reading 1D results with cst.results, S-parameter and time-domain plots, and the separate path to schematic Z-parameters."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485130&idx=1&sn=6508d856a9ff55f315d65e0b3b8775e7)

## Background

A solver run from Python is one call. What comes after it is not: S-parameters, port signals, an FFT for the spectrum, then a separate path through the schematic for the circuit results. Each result type comes back as a different object, and each plot needs its own code.

The model for the run is the T-Splitter waveguide, with the time domain solver (T-Solver) and an 8 to 10 GHz range. The scripts below take it from an unrun project to plotted S-parameters and Z-parameters.

## 1. Before you start

The model and solver settings come from the modeling walkthrough: T-Splitter waveguide, 8 to 10 GHz, time domain solver, a 9 GHz field monitor.

If that project is still open, keep it. If not, rebuild it with the VBA block from Part 2 before running anything here.

![The solver set to the time domain solver, with the frequency range 8 to 10 GHz](images/02.webp)

## 2. Solve

### Run the solver

Start the solve:

```python
mws_project.model3d.run_solver()
```

The CST window shows the progress bar.

![The solver running with the progress bar in CST](images/03.webp)

By default, `run_solver()` returns to Python only when the simulation finishes. If you need the call to return before the solver finishes, set a timeout on it.

### Save the results

When the solver is done, save the project:

```python
mws_project.save()
```

The project is written to the path set earlier. If you did not change it, that is the current user's `TEMP` folder, `C:\Users\<Users>\AppData\Local\Temp`.

### Open the results

Results are read through `cst.results`:

```python
result_project = cst.results.ProjectFile(tmp + r"\CST_TEST.cst")
```

Run that as it is and it fails, because the project is already open.

![The error saying the project is already open](images/04.webp)

The restriction is by design. By default, the results of a project open in CST Studio Suite cannot be read from outside. There are two ways around it:

- Close the project with `mws_project.close()` and read the results from the closed file.
- Pass `allow_interactive=True` to lift the restriction.

The second option keeps the project open:

```python
result_project = cst.results.ProjectFile(tmp + r"\CST_TEST.cst", allow_interactive=True)
```

![ProjectFile opened with allow_interactive=True](images/05.webp)

## 3. Post-processing

Read both the field results and the circuit results and plot them. The post-processing uses `IPython`; make sure it is installed and working.

### Plot the field results

In the GUI, field results are reached through the Navigation Tree on the left. Python reaches the same results through the result items.

![Field results selected in the CST Navigation Tree](images/06.webp)

Load the items into Python variables:

```python
s11 = result_project.get_3d().get_result_item("1D Results\S-Parameters\S1,1")
TD_in =  result_project.get_3d().get_result_item("1D Results\Port signals\i1")
TD_ref =  result_project.get_3d().get_result_item("1D Results\Port signals\o1,1")
```

`type()` shows what the object is:

```python
type(TD_in)
```

The answer is `_cst_results.ResultItem`.

![The result type _cst_results.ResultItem in the notebook](images/07.webp)

That type is specific to CST. Pull the data into standard arrays before running FFT, IFFT or any other operation on it:

```python
ss = np.asarray([s11.get_xdata() , s11.get_ydata()])
tt = np.asarray([TD_in.get_xdata() , TD_in.get_ydata()])
tt2 = np.asarray([TD_ref.get_xdata() , TD_ref.get_ydata()])

ss[0,:].real
```

![The result data converted into numpy arrays](images/08.webp)

The plots follow.

#### S-parameter magnitude and phase

```python
%matplotlib inline
plt.figure(figsize=(9,5))
plt.plot(s11.get_xdata(),20*np.log10(np.absolute(np.asarray(s11.get_ydata()))))
plt.title('S-Parameter Magnitude')
plt.ylabel('Mag in dB')
plt.xlabel('Freq. in GHz')
plt.grid(True)
plt.ylim((-38,-18))
plt.xlim((8,10))

plt.figure(figsize=(9,5))
plt.plot(s11.get_xdata(),np.angle(np.asarray(s11.get_ydata()),deg=True))
plt.title('S-Parameter Phase')
plt.ylabel('Phase in deg')
plt.xlabel('Freq. in GHz')
plt.grid(True)
plt.ylim((-180,180))
plt.xlim((8,10))   
```

![S11 magnitude and phase](images/09.webp)

#### Time-domain signals

The incident and reflected signals at port 1:

```python
%matplotlib inline
plt.ion()
plt.figure(figsize=(9,5))
plt.plot(TD_in.get_xdata(),TD_in.get_ydata())
plt.title('TD In ')
plt.ylabel('Amp')
plt.xlabel('Time in ns')
plt.grid(True)

plt.figure(figsize=(9,5))
plt.plot(TD_ref.get_xdata(),TD_ref.get_ydata())
plt.title('TD ref ')
plt.ylabel('Amp')
plt.xlabel('Time in ns')
plt.grid(True)
```

![Incident and reflected signals in the time domain](images/10.webp)

#### Frequency domain

Take an FFT of the time signals and plot the spectrum:

```python
td_fft=np.fft.fft(tt,n=10*len(tt[0]),axis=1)
td2_fft=np.fft.fft(tt2,n=10*len(tt2[0]),axis=1)
freq = np.fft.fftfreq(10*len(tt2[0]), tt2[0,1] - tt2[0,0])

plt.figure(figsize=(9,5))
plt.xlabel('Freq. in GHz')
plt.title('FFT of TD In & TD_ref ')
plt.grid(True)
plt.ylim((0,0.5))
plt.xlim((6,12))
plt.plot(freq,abs(td_fft[1])*(tt[0,1] - tt[0,0]))
plt.plot(freq,abs(td2_fft[1])*(tt2[0,1] - tt2[0,0]))
```

![Incident and reflected signals in the frequency domain](images/11.webp)

### Plot the circuit results

Everything so far is a field result. The schematic holds another set of results, the ones CST calls circuit results, and Python reaches them through different objects.

![The Z-parameter result in the CST schematic view](images/12.webp)

#### Set up the external ports

Connect the external ports to the Python session and configure them:

```python
prj_schematic = mws_project.schematic
prj_external_port = prj_schematic.ExternalPort
prj_block = prj_schematic.Block
prj_net = prj_schematic.Net

# Set up external ports...
prj_external_port.Reset()
prj_external_port.Name("1")
prj_external_port.Position(49850, 49950)
prj_external_port.Create()

prj_external_port.Reset()
prj_external_port.Name("2")
prj_external_port.Position(49850, 50020)
prj_external_port.Create()

prj_external_port.Reset()
prj_external_port.Name("3")
prj_external_port.Position(50325, 49950)
prj_external_port.Create()

# Connect external ports
connections = [[0 for x in range(3)] for y in range(2)]
connections[0][0] = "Block"
connections[0][1] = "MWSSCHEM1"
connections[0][2] = 0
connections[1][0] = "Externalport"
connections[1][1] = "1"
connections[1][2] = 0

prj_net.Reset()
prj_net.AddComponentPorts("", connections, False)
prj_net.Apply()

connections[0][0] = "Block"
connections[0][1] = "MWSSCHEM1"
connections[0][2] = 1
connections[1][0] = "Externalport"
connections[1][1] = "2"
connections[1][2] = 0

prj_net.Reset()
prj_net.AddComponentPorts("", connections, False)
prj_net.Apply()

connections[0][0] = "Block"
connections[0][1] = "MWSSCHEM1"
connections[0][2] = 2
connections[1][0] = "Externalport"
connections[1][1] = "3"
connections[1][2] = 0

prj_net.Reset()
prj_net.AddComponentPorts("", connections, False)
prj_net.Apply()
```

Calling the macro does the same setup in one line, and much faster:

```python
prj_schematic.RunMacro("Construct\Add Ports to all pins of a block")
```

The GUI route is the same operation: switch to the schematic, open VBA Macros, choose Construct, then Add Ports to all pins of a block.

![The Construct menu with Add Ports to all pins of a block selected](images/13.webp)

#### Compute the Z-parameters

With the ports defined and connected, set up and run a Z-parameter task:

```python
# set up S-parameter task
prj_sim_task = prj_schematic.SimulationTask

# create task
prj_sim_task.Reset()
prj_sim_task.Type("S-Parameters")
prj_sim_task.Name("ZPara1")
prj_sim_task.SetProperty("maximum frequency range", "True")
prj_sim_task.Create()

# request Z-parameters and set port impedance
prj_sim_task.SetResultOption("Z-Parameters", "On (Parametric)")

# and update
prj_sim_task.Update()
```

#### Plot the Z-parameters

The same method used for the field results applies:

```python
z11_schem = result_project.get_schematic().get_result_item(r"Tasks\SPara1\Z-Parameters\Z1,1")

z11 = np.transpose(np.asarray([z11_schem.get_xdata(), z11_schem.get_ydata()]))

%matplotlib inline
plt.figure(figsize=(9,5))
plt.plot(z11[:,0].real, np.abs(z11[:,1]))
plt.title('Z-Parameter Magnitude')
plt.ylabel('Magnitude (linear)')
plt.xlabel('Freq. in GHz')
plt.grid(True)
plt.xlim((8,10))
plt.semilogy()
```

![Z11 magnitude plotted on a logarithmic scale](images/14.webp)

## Summary

- Field results and circuit results live in different objects, so each needs its own script.
- If IPython throws warnings or errors during the test, replace `%matplotlib notebook` with `%matplotlib inline`.

---

{{< zsxq-cta bullets="Working Python scripts for every step of the CST workflow|The parameter sweep and optimization recipes I actually use|Error messages I have hit, and what each one really meant|The full project files, so you can run them instead of rebuilding them" >}}
