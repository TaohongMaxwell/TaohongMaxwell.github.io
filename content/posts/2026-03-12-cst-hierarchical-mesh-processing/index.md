---
date: 2026-03-12
draft: false
title: "Hierarchical Mesh Processing for Complex Electromagnetic Scenarios"
cover:
  image: "images/fig4-1.webp"
  alt: "Adaptive tetrahedral mesh refinement on a 5G antenna array"
  caption: ""
  relative: true
  hidden: false
categories:
  - EM Simulation
tags:
  - CST
  - EM Simulation
  - Mesh Generation
  - Solver Selection
  - Simulation Accuracy
summary: "A practical guide to hierarchical meshing in CST Studio Suite: how full-wave and asymptotic solvers map to hexahedral, tetrahedral, octree, and surface meshes, when to use automatic, semi-automatic, or manual mesh generation, and how to balance accuracy against cost in frequency-domain, time-domain, and electrically large simulations."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**: [read the Chinese original](https://mp.weixin.qq.com/s/LKDJS6MsoGJVFw7FvXCWEQ)

![Cover illustration: a mesh grid representing a discretized simulation domain](images/cover.webp)

## Abstract

Mesh generation is a core component of the preprocessing phase in electromagnetic simulation, where accuracy and efficiency directly affect confidence in simulation results and computational cost. This paper examines CST Studio Suite as the primary platform while referencing characteristics of other simulation tools to explore mesh generation strategies and engineering practices for different solver algorithms. We analyze the algorithmic mechanisms and mesh topology characteristics of full-wave solvers, including time domain, frequency domain, and integral equation solvers, as well as high-frequency solvers such as asymptotic solvers, to establish relationships between solver types and mesh configurations. We summarize the technical characteristics and applicable scenarios of three mesh generation modes: fully automatic, semi-automatic, and manual. Optimization strategies combining adaptive iterative refinement with manual intervention are proposed based on different requirements of time domain and frequency domain simulations. Mesh processing experiences across general, frequency domain, time domain, and complex scenarios are presented. Results show that flexible application of hierarchical strategies and differentiated configurations can achieve a reasonable balance between computational efficiency and simulation accuracy, providing systematic methodological guidance for electromagnetic simulation engineering practices.

**Keywords:** CST Studio Suite; Electromagnetic Simulation; Mesh Generation; Solver Algorithms; Mesh Optimization; Simulation Accuracy

## 1. Introduction

CST Studio Suite, abbreviated as CST, is high-performance three-dimensional electromagnetic simulation software for electromagnetic component and system design, analysis, and optimization [1]. In the electromagnetic simulation process, the accuracy and efficiency of mesh generation directly determine the resolution of spatial electromagnetic field distribution, forming core factors that affect product development cycles, simulation confidence, and innovation capabilities. Given complex engineering application scenarios and diverse computational scales, engineers must develop targeted mesh generation strategies. CST offers advanced mesh control capabilities that adapt to multiple solving requirements, making it a common tool across numerous simulation scenarios. This paper focuses on CST software while considering characteristics of other simulation tools to explore mesh generation strategies and practical experiences for different solver algorithms in the simulation preprocessing phase, aiming to provide guidance for engineering applications in related fields.

## 2. Solver Overview

Mesh generation strategies are closely tied to solving algorithms and methods. Before examining mesh technology, we first outline the solver system. Taking the high-frequency simulation module in CST Microwave Studio as an example, its solver architecture can be classified along different dimensions. By mesh topology, solvers split into volume-mesh solvers and surface-mesh solvers. By core algorithm, they fall into full-wave solvers and high-frequency solvers [2], [3], [4], [5]. Since algorithmic mechanisms directly determine the mathematical modeling approach and discretization characteristics of electromagnetic field problems, this paper follows the algorithm type classification, focusing on the algorithmic principles of various solver types and their corresponding mesh generation characteristics to establish the theoretical foundation for algorithm-mesh mapping. Table 2.1 summarizes the characteristics of different solver types.

**Table 2.1 — Summary of characteristics for different solver types**

| Solver | Abbreviation | Algorithm | Mesh type | Typical applications |
| --- | --- | --- | --- | --- |
| Time domain solver | T-Solver | Full-wave (FIT) | Hexahedral | Broadband analysis, transient response, EMI/EMC, PCB and package simulation |
| Transmission Line Method solver | TLM-Solver | Full-wave (TLM) | Octree | Broadband analysis, complex geometries, transient simulation, multiscale problems |
| Frequency domain solver | F-Solver | Full-wave (FEM) | Tetrahedral | Narrowband analysis, resonant structures, filter design, high-Q devices, waveguide analysis |
| Integral equation solver | I-Solver | Full-wave (MoM-MLFMM) | Surface | Electrically large scenarios, RCS calculation, open-space problems, antenna arrays |
| Asymptotic solver | A-Solver | High-frequency (SBR) | Surface | Very large scenarios, high-frequency RCS, antenna installed performance, ray tracing |

### 2.1 Full-Wave Solvers

Full-wave algorithms are electromagnetic field numerical simulation methods capable of directly and completely solving Maxwell equations. In CST, the time domain solver (T-Solver and TLM-Solver), the frequency domain solver (F-Solver), and the integral equation solver (I-Solver) all belong to the full-wave category, though each differs in mesh topology, computational mechanism, and applicable scenarios.

The time domain solver employs a hexahedral or octree mesh. Its main advantage is high computational efficiency: a single simulation obtains port excitation responses across the entire frequency band, and it supports GPU acceleration with typical speedup ratios of 5 to 10 times [2], [3], [7], [8].

The frequency domain solver uses a tetrahedral mesh, suitable for high-precision calculations at single frequency points. It obtains excitation results for all ports at a single frequency in one solution and supports broadband frequency sweeping. This solver incorporates built-in adaptive mesh refinement iteration, which effectively ensures convergence and accuracy of simulation results. Since CST 2025, domain decomposition method (DDM) simulation also supports GPU acceleration.

The integral equation solver targets simulations of electrically large problems such as large antennas, base stations, and their surrounding environments. It adopts surface mesh discretization and solves using the method of moments (MoM) combined with the multilevel fast multipole method (MLFMM), significantly reducing memory consumption and computational complexity while maintaining accuracy [4], [6], [9].

### 2.2 High-Frequency Solvers

High-frequency algorithms complement full-wave algorithms, showing advantages in handling electrically large problems. CST provides corresponding high-frequency solvers. Among these, the asymptotic solver or A-Solver is based on high-frequency approximation theory and employs the shooting and bouncing rays (SBR) method for solving. This method requires meshing only object surfaces rather than the entire computational space, substantially reducing the number of system unknowns [10], [11], [12].

The asymptotic solver targets electrically large problems where geometric dimensions exceed 50 working wavelengths. Typical applications include radiation characteristic analysis of large antenna arrays and radar cross-section (RCS) calculations for targets such as aircraft and ships. For such problems, solving directly with full-wave algorithms such as finite-difference time-domain (FDTD) or the finite element method (FEM) makes computational load and memory requirements grow exponentially with electrical size, often beyond hardware capacity. High-frequency asymptotic solvers effectively address these computational bottlenecks while maintaining engineering accuracy, providing efficient solutions for simulations of electrically large electromagnetic problems.

## 3. Mesh Generation

### 3.1 Mesh Types

Based on the mesh topology structures from the solver classification above, this section elaborates their geometric forms and discretization characteristics. Figure 3.1 displays mesh types in CST Microwave Studio. By spatial dimension, computational meshes divide into volume meshes and surface meshes. Volume meshes fill the three-dimensional computational domain, and their elements are mainly tetrahedra and hexahedra [13], [14], [15]. Tetrahedral meshes suit complex geometric structures, while hexahedral meshes show good adaptability to irregular geometric models. Octree meshes have non-uniform cell sizes, but their topology still counts as hexahedral. Surface meshes discretize object boundaries, and their elements are typically triangles or quadrilaterals. Understanding mesh topology types and geometric characteristics forms the foundation for grasping discretization mechanisms of different solvers and formulating corresponding simulation strategies.

![Figure 3.1 — Mesh types in CST Microwave Studio: (a) tetrahedral, (b) hexahedral, (c) octree, (d) surface mesh](images/fig3-1.webp)

### 3.2 Mesh Generation Methods

Depending on how much manual intervention the process allows, existing strategies fall into three modes: fully automatic, semi-automatic, and pure manual.

#### Fully Automatic Mesh Generation Methods

Fully automatic mesh generation refers to discretization strategies where the mesh generation process is entirely decided by built-in solver algorithms without user intervention. Typical examples include adaptive mesh iteration based on the frequency domain finite element method, such as ANSYS HFSS and the CST F-Solver, as well as intelligent mesh accuracy control functions in some time domain simulation software.

Adaptive mesh iteration is widely applied in frequency domain tetrahedral meshes, mainly because the solving mode of frequency domain solvers adapts to this iteration mechanism [16], [17], [18]. Figure 3.2 uses the CST Microwave Studio frequency domain solver as an example. During frequency-domain simulation, the solver calculates each frequency point independently, then obtains S-parameter results for the entire frequency band through interpolation. Therefore, a single frequency point, by default the highest frequency in the simulation range, can be calculated first. Through multiple mesh refinement iterations, the process continues until Delta S, the change in S-parameters at that frequency between two consecutive passes, falls below the default threshold (typically 0.02). Applying this mesh generation strategy to calculations at other frequency points ensures accuracy across the entire frequency band.

![Figure 3.2 — (a) Frequency domain solver parameters and (b) adaptive tetrahedral mesh refinement in CST 2026](images/fig3-2.webp)

Time domain algorithms only produce S-parameters after a complete run. Since the whole model must be solved to compare results before and after refinement, adaptive iteration is less efficient than in frequency domain. As shown in Figure 3.3a, although the CST time domain solver supports adaptive iteration refinement, it is typically not enabled by default. In the CST 2026 version, the TLM solver has supported efficient adaptive mesh technology (Figure 3.3b), marking progress in fully automatic mesh generation for TLM algorithms.

![Figure 3.3 — Both the FIT (a) and TLM (b) time domain solvers support adaptive mesh refinement in CST 2026](images/fig3-3.webp)

In practice, fully automatic mesh generation performs well with frequency-domain tetrahedral meshes and is generally recommended. In time domain hexahedral mesh scenarios, it is recommended only for models with simple structures or pre-simulation phases. For large, complex time-domain models with high accuracy requirements, this strategy's efficiency and reliability often fall short of engineering needs.

#### Semi-Automatic Mesh Generation Methods

Semi-automatic mesh generation introduces human intervention mechanisms based on fully automatic mesh generation, allowing users to configure key mesh parameters. Specifically, users control the mesh in local regions by setting maximum and minimum mesh step sizes, customizing step size ratios, and dividing mesh groups with different attributes. Figure 3.4a shows the interface for the CST time domain solver setting the global mesh, where maximum and minimum mesh can be controlled.

CST semi-automatic mesh generation also supports mesh edge refinement (Figure 3.4b), as well as alignment settings for geometric models and features (Figure 3.4c). Its typical application appears in the mesh group function of the CST T-Solver and TLM-Solver time domain solvers, where the aforementioned mesh generation rules apply to each mesh group, aiming to optimize discretization accuracy at critical parts through precise control of mesh density in sensitive regions.

![Figure 3.4 — CST global mesh control: (a) global mesh setting, (b) volume and edge refinement, (c) snapping setting](images/fig3-4.webp)

In practice, semi-automatic mesh generation applies to both time-domain and frequency-domain solvers, though the usage differs. In time domain scenarios, it typically reduces maximum mesh step sizes to achieve mesh refinement. In frequency domain scenarios, it typically increases minimum mesh step sizes to avoid excessively dense meshes in specific regions. Reasonable mesh group settings effectively balance computational resources and simulation accuracy, ensuring mesh resolution in regions with intense electromagnetic field distribution meets numerical convergence requirements, thereby enhancing overall simulation result credibility.

#### Pure Manual Mesh Generation Methods

Pure manual mesh generation technology grants users complete control over mesh topology structures, supporting direct modification and insertion operations on the mesh for specific model regions. Specifically, modification operations cover deleting redundant mesh lines or manually adding key mesh lines to adjust local mesh topology connections. Insertion operations focus on on-demand mesh refinement, such as achieving equidistant refinement by setting mesh quantities or performing uniform refinement according to specified spacing.

This approach suits electrically large, complex scenarios such as complete vehicles, ships, and microwave anechoic chambers. In such applications, users can rely on dedicated simulation software with manual mesh control to refine mesh density in critical regions.

Compared with fully automatic or semi-automatic strategies, manual meshing requires more time but effectively resolves the tension between growing mesh counts and limited computational resources in electrically large scenarios, ensuring simulation models maintain feasible computational scales while meeting accuracy requirements.

## 4. Mesh Optimization

A meshing strategy has to match how the numerical algorithm behaves in space and time, and time-domain and frequency-domain simulations differ sharply here. The CST 5G Antenna Array example (without the phone model) shows the meshing results below.

For frequency domain algorithms, tetrahedral mesh generation generally adopts adaptive iterative refinement [16], [19], [20], with results shown in Figure 4.1. This technology has matured through long-term development and can generate high-precision discretized meshes in most application scenarios. Some cutting-edge simulation packages have even added machine learning to assist mesh generation, improving both efficiency and quality.

![Figure 4.1 — Tetrahedral mesh results after adaptive iterative refinement](images/fig4-1.webp)

Hexahedral mesh generation in time domain simulations tends to adopt manual intervention strategies, with results shown in Figure 4.2. Although the CST time domain solver supports adaptive iterative refinement, it is typically not enabled by default. Time domain algorithms need a full solution before you can judge the effect of refinement, so adaptive iteration is slower than manual control through local mesh groups. This mode depends heavily on the engineer's professional experience. Experienced engineers can more accurately identify electromagnetic field sensitive regions and optimize local discretization accuracy through targeted mesh quality control measures. In time-domain practice, engineer experience often decides mesh quality and, with it, how much the final results can be trusted.

![Figure 4.2 — Hexahedral mesh results after local refinement through mesh group settings](images/fig4-2.webp)

## 5. Meshing Experience

Across general electromagnetic simulation software, mesh optimization should be differentiated by scenario and solver type [21], [22].

In general scenarios, start from the engineering templates. CST uses enhanced material approximation, including PBA and TST, to reduce the staircase effects of traditional hexahedral meshes. Engineering templates raise the floor on mesh quality and reduce trial-and-error in initial modeling.

For frequency-domain solving, use adaptive iterative refinement. This function automatically performs targeted refinement on initial meshes in error-concentrated regions based on solver error statistics or Delta S, typically achieving relatively high mesh accuracy.

For time-domain solving, use local mesh refinement. Key parts such as radiation sources and excitation ports should receive focused mesh refinement to ensure discretization accuracy in regions with intense electromagnetic field variations.

For particularly complex scenarios, adopt a layered strategy. First, mesh group functions adjust the local mesh. Subsequently, manual intervention covers regions that mesh groups cannot control. When necessary, pure manual mesh generation methods achieve refined control.

Flexible application of these hierarchical strategies achieves a reasonable balance between computational efficiency and simulation accuracy. Table 5.1 summarizes the optimization methods and key focus areas for each scenario.

**Table 5.1 — Summary of optimization methods and key focus areas for different simulation scenarios**

| Simulation scenario | Optimization method | Key focus areas |
| --- | --- | --- |
| General methods | Engineering templates | None |
| Frequency domain simulation | Adaptive iteration | Whether complex but non-EM-sensitive regions cause an overly dense mesh |
| Time domain simulation | Local mesh refinement | Radiation sources, excitation ports, and other EM-sensitive regions |
| Particularly complex scenarios | Mesh groups for local adjustment, then manual intervention in regions that mesh groups cannot control | EM-sensitive regions such as radiation sources and excitation ports, plus whether complex but non-EM-sensitive regions have an overly dense mesh |

## Conclusion

This paper presents the mesh and algorithm characteristics of different solvers and analyzes the principles and applicability of various mesh generation technologies. On this basis, mesh optimization strategies for time domain and frequency domain simulation scenarios are discussed in detail, and mesh processing engineering experiences for different simulation environments are summarized. Flexible application of hierarchical strategies and differentiated configurations effectively resolves discretization difficulties in complex electromagnetic simulations, achieving a reasonable balance between computational efficiency and simulation accuracy, and providing theoretical foundations and technical guidance for engineering practices in related fields.

## References

[1] Dassault Systèmes. CST Studio Suite 2026: 3D Electromagnetic Simulation Software [EB/OL]. 2026. https://www.3ds.com/products/simulia/cst-studio-suite

[2] Weiland T. A discretization method for the solution of Maxwell's equations for six-component fields[J]. Electronics and Communication Engineering (AEÜ), 1977, 31(4): 116-120.

[3] Clemens M, Weiland T. Discrete Electromagnetism with the Finite Integration Technique[J]. Progress In Electromagnetics Research, 2001, 32: 65-87.

[4] Harrington R F. Field Computation by Moment Methods[M]. New York: IEEE Press, 1993. ISBN: 978-0-89874-465-1

[5] Jin J M. The Finite Element Method in Electromagnetics[M]. 3rd ed. Hoboken, NJ: Wiley-IEEE Press, 2014. ISBN: 978-1118571361

[6] Rokhlin V. Rapid solution of integral equations of scattering theory in two dimensions[J]. Journal of Computational Physics, 1990, 86(2): 414-439.

[7] Yee K S. Numerical solution of initial boundary value problems involving Maxwell's equations in isotropic media[J]. IEEE Transactions on Antennas and Propagation, 1966, 14(3): 302-307.

[8] Christopoulos C. The Transmission-Line Modeling Method: TLM[M]. New York: IEEE Press, 1995. Online ISBN: 9780470546659; Print ISBN: 9780780310179

[9] Chew W C, Jin J M, Michielssen E, Song J M. Fast and Efficient Algorithms in Computational Electromagnetics[M]. Boston, MA: Artech House, 2001. ISBN: 978-1580531520

[10] Kouyoumjian R G, Pathak P H. A uniform geometrical theory of diffraction for an edge in a perfectly conducting surface[J]. Proceedings of the IEEE, 1974, 62(11): 1448-1461.

[11] Ling H, Chou R C, Lee S W. Shooting and bouncing rays: A novel technique for computing the RCS of complicated targets[J]. IEEE Transactions on Antennas and Propagation, 1989, 37(2): 148-156.

[12] McNamara D A, Pistorius C W I, Malherbe J A G. Introduction to the Uniform Geometrical Theory of Diffraction[M]. Boston, MA: Artech House, 1990. ISBN: 978-0890064702

[13] George P L, Borouchaki H. Delaunay Triangulation and Meshing: Application to Finite Elements[M]. Paris: Hermès, 1998. ISBN: 978-1852333331

[14] Owen S J. A survey of unstructured mesh generation technology[C]//Proceedings of the 7th International Meshing Roundtable. Pittsburgh, PA, 1998: 239-267.

[15] Frey P J, George P L. Mesh Generation: Application to Finite Elements[M]. 2nd ed. London: ISTE Ltd, 2008. ISBN: 978-1848210745

[16] Ainsworth M, Oden J T. A Posteriori Error Estimation in Finite Element Analysis[M]. New York: Wiley-Interscience, 2000. ISBN: 978-0471374633

[17] Bank R E, Smith R K. Mesh smoothing using a posteriori error estimates[J]. SIAM Journal on Numerical Analysis, 1997, 34(3): 979-997.

[18] ANSYS Inc. ANSYS HFSS Help: Adaptive Mesh Refinement[EB/OL]. 2026. https://www.ansys.com/products/electronics/ansys-hfss

[19] Li X, Shephard M S, Beall M W. 3D anisotropic mesh adaptation by mesh modification[J]. Computer Methods in Applied Mechanics and Engineering, 2005, 194(48-49): 4915-4950.

[20] Müller D, Clemens M. Adaptive mesh refinement for time-domain electromagnetic simulations using FIT[J]. IEEE Transactions on Magnetics, 2009, 45(3): 1234-1237.

[21] Davidson D B. Computational Electromagnetics for RF and Microwave Engineering[M]. Cambridge: Cambridge University Press, 2005. ISBN: 978-0521838592

[22] Peterson A F, Ray S L, Mittra R. Computational Methods for Electromagnetics[M]. New York: IEEE Press, 1998. ISBN: 978-0780311220

---

{{< zsxq-cta bullets="Complete mesh strategy tables per solver and scenario|Solver-selection checklists and convergence troubleshooting|Time-domain vs. frequency-domain mesh rules with worked examples|The mistakes I made first, and how to avoid them" >}}
