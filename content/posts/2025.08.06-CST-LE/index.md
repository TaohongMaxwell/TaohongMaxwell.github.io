---
date: 2025-08-06
draft: false
title: "CST Studio Suite Learning Edition: What It Is and How to Install It"
categories:
  - EM Simulation
tags:
  - CST
  - Learning Edition
  - Installation
  - Licensing
summary: "A practical guide to the free CST Studio Suite Learning Edition: what its solver and model-size limits are, what it cannot do, and how students, educators and researchers can download, install and run a first simulation."
cover:
  image: "image.png"
  alt: "CST Studio Suite Learning Edition"
  caption: "CST Learning Edition"
  relative: true
  hidden: false
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247485854&idx=1&sn=8e7f57d25b593a5d7a24b92974dbf050)

## Introduction

If you are studying electromagnetic theory, you need a real solver at some point. Reading about field distributions does not teach you how a simulation package behaves when the geometry stops looking like a textbook example. The same is true if you are a simulation beginner or a CAE enthusiast without an engineering job: hands-on practice is the fastest way in.

Dassault Systèmes provides virtual twin experiences for companies and individuals, with sustainable innovation and harmony across products, nature and life as the stated goal. The product relevant here is SIMULIA's CST Studio Suite, specifically the Learning Edition that Dassault Systèmes offers free for study and teaching.

## About CST Studio Suite

CST Studio Suite is a high-performance 3D electromagnetic simulation package for designing, analyzing and optimizing EM components and systems. Its solvers for the whole EM spectrum sit inside one unified user interface. They can be coupled for hybrid simulation, so an engineer can analyze a complete system with multiple components in one pass, using efficient and direct methods, instead of stitching separate tools together. Co-design with other SIMULIA products brings EM simulation into the design flow and pushes development from the earliest stage.

Product details: https://www.3ds.com/products/simulia/cst-studio-suite

![CST Studio Suite product page on the Dassault Systèmes website](images/01.webp)

### The Learning Edition

The Learning Edition used to be called the CST Studio Suite Student Edition or Education Edition. One reason for the change: learning is a lifelong task, not something limited to people enrolled at an academic institution.

CST Studio Suite Learning Edition is free for students, educators and researchers, for personal and teaching use. It is meant to bring you into the world of EM simulation and make Maxwell's equations easier to grasp.

Compared with the full commercial edition:

| Aspect | Learning Edition | Commercial edition |
|---|---|---|
| Solvers | Basic solvers: time domain, frequency domain, low frequency, static field, thermal; no circuit simulator | Full solver set, including the advanced circuit simulator |
| Model size | Mesh capped at 100,000 hexahedral or 20,000 second-order tetrahedral cells; CAD face count capped at 500 | No mesh size limit; very large CAD models supported |
| Advanced compute | No distributed computing, MPI or GPU acceleration; no periodic or unit cell boundary conditions | Distributed computing and GPU acceleration; advanced boundary conditions |
| Workflow | No CAD import or export; no optimization; History Blocks cannot be edited | Full CAD interaction; built-in optimization toolkit; fully parametric editing |
| System and extensibility | No VBA macro editor; no command line or job control center; Windows only | VBA and Python scripting; command line and cluster management; cross-platform |

Apart from those limits, the free edition still gives you Dassault Systèmes' visualization engine and several of the most advanced solvers in CST Studio Suite. That makes it a good fit for coursework and for anyone who wants to become more fluent with the tool. You can download it free from the SIMULIA community.

### How to get it

![The CST Studio Suite product page](images/02.webp)

Go to the CST Studio Suite product page:
https://www.3ds.com/products/simulia/cst-studio-suite

![The FAQ section with the first question expanded](images/03.webp)

Scroll down to the FAQ section, expand the first question, and follow the Learning Edition link in the answer.

![The CST Studio Suite Learning Edition page](images/04.webp)

![Tutorials and installation instructions at the bottom of the Learning Edition page](images/05.webp)

Keep scrolling to the bottom of the page for the installation instructions and tutorials.

## Installation

### 1. Download the installer

![The Support menu path to Software Downloads](images/06.webp)

Visit the Dassault Systèmes website and follow the path to the software download page, or go directly to:
https://www.3ds.com/support/software-downloads

![The 3DEXPERIENCE platform sign-in page](images/07.webp)

Log in to your 3DEXPERIENCE platform account. If you do not have one, register first.

![Selecting CST Studio Suite 2025 for Windows 64-bit](images/08.webp)

Follow the instructions, select CST 2025 WIN64, and download the installer to your machine.

### 2. Before you install

**Hardware requirements for the Learning Edition**

- IBM PC compatible CPU (Intel Xeon recommended)
- OpenGL compatible GPU
- 4 GB of RAM or more
- 30 GB of free disk space or more

**Administrator rights**

- Installing the software usually requires administrator rights.
- If you do not have administrator rights on your machine, ask your system administrator for help.

**Internet connection on first run**

- The first launch of the Learning Edition needs a working internet connection, because the software obtains its license automatically.
- Once the license is obtained, the connection is no longer needed.

**Operating system and coexistence**

- The Learning Edition runs on Windows only: Windows 10 and later, or Windows Server 2016 and later.
- It cannot run in a virtual machine.
- It cannot be installed on a machine that already has the commercial CST Studio Suite.

### 3. Install the software

Extract the downloaded archive, find the `.exe` file in the folder, double-click it, and follow the prompts.

Installation does not require a license import. Click Next through the wizard and the Learning Edition is ready to run.

![The extracted installer folder](images/09.webp)

### 4. Start the Learning Edition

The first launch needs internet access. A dialog appears.

Enter any email address. The address of your 3DEXPERIENCE platform account works. The computer's MAC address is selected automatically and used for the automatic license request.

Click OK after entering the address. The software is ready to use.

![The first-run dialog confirming personal and educational use](images/10.webp)

## Running a simulation

Double-click the desktop icon to open the Learning Edition. Only the basic modules are present.

Create a new MWS project.

![The Learning Edition start page with the High Frequency module selected](images/11.webp)

Enter the High Frequency module (CST Microwave Studio). The design environment carries a "CST Studio Suite Learning Edition" mark.

![The design environment with the Learning Edition mark](images/12.webp)

Create an HF project and enter the design environment.

Run the dipole antenna example from the macro scripts. It is a quick way to confirm that the solver runs.

![Running the built-in dipole antenna macro](images/13.webp)

![The generated dipole antenna model](images/14.webp)

Once the model is built, run the solver directly. The example is simple, so the calculation finishes quickly. Then inspect the results: the energy convergence curve, the S-parameters, the electric field distribution and the far field.

![Field energy over time, showing convergence](images/15.webp)

![The S-parameter results](images/16.webp)

![The electric field distribution on the dipole](images/17.webp)

![The far-field result](images/18.webp)

## Summary

- Learning Edition files are not compatible with the commercial version, and neither can read the other's files. The Learning Edition runs on Windows only, cannot run in a virtual machine, and cannot be installed on a machine that already has the commercial CST Studio Suite.
- The Learning Edition does not come with full commercial technical support, but the basic simulation workflow and common problems are covered in the SIMULIA community and online.
- The limits are real, but this is genuine licensed software provided by Dassault Systèmes. When you have no commercial license, the Learning Edition is a reasonable option. It also saves you from an awkward conversation with a Dassault technical expert while running unlicensed software.

---

{{< zsxq-cta bullets="Installation and licensing troubleshooting for the Learning Edition|The full step-by-step setup with every screenshot|The solver and model-size limits explained|Notes on what the Learning Edition can and cannot do" >}}
