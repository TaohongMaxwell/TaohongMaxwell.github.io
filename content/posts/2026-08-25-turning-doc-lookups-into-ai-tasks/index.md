---
date: 2026-08-25
draft: false
title: "Turning \"Look It Up in the Docs\" Into a Task AI Can Do"
cover:
  image: "images/01.webp"
  alt: "Humanoid robot cover illustration"
  caption: ""
  relative: true
  hidden: false
categories:
  - AI
tags:
  - AI Agent
  - CST
  - Prompt Engineering
  - Knowledge Base
  - Skill
summary: "A narrative account of building CST-HELP, a skill that turns CST help-document lookups into an agent-executable process, using a live client demo and a real troubleshooting case to show what the agent can and cannot do."
---

> Originally published in Chinese on my WeChat public account **TaohongMaxwell**:
> [read the Chinese original](https://mp.weixin.qq.com/s?__biz=MzI4MTkwNzk4Mw==&mid=2247486094&idx=1&sn=ca1f7725e9d7b820d24cd72dde382f0f)

![An open-source humanoid robot used as the article cover image](images/01.webp)

Last month I ran an online CST electromagnetic simulation training session for a university client. The afternoon part was nearly over when the client asked over the call:

"Can you share that Skill of yours?"

He meant something from two videos on my Bilibili channel. One covered an AI agent driving the entire CST simulation workflow. The other was a case of Claude Code, an AI coding tool, driving CST simulation.

The Skill in those videos was written by an AI following my approach: write down, step by step, how to find an answer in the CST help documentation, and let the AI follow it. It worked well for me, but the script structure was messy and most of the comments carried no useful information.

My first reaction was to keep it. I said it was something I had written quickly and was not ready to share, and that he could search GitHub for CST-related Skills and MCP servers that other people had generously shared. Then I searched in front of him, and there were quite a few results.

He did not push further. He said:

"Anyone can write a Skill like this with an AI agent. What makes it work is industry experience. Yours must be deeper than most engineers', so we would like to learn more about how you do it."

That pleased me more than I should admit. I decided on the spot to demo the CST-HELP skill I had written. The principle and the result were roughly the same as what we had shared in a workshop. He was pleased, and he and his colleagues watched closely.

What follows is the longer version of that demo.

## The question I heard most

In the years I have spent doing EM simulation technical service, especially after ChatGPT became popular, the question I heard most was this: can you feed the help documentation to an AI and let it answer directly?

Most of the people asking were young engineers new to the field. They had just left university and did not know the limits of the software. Others were product design engineers doing several jobs at once, running simulation on the side, who wanted answers from the documentation but had no time to read it.

CST's documentation runs to a lot of pages. Looking up one term can mean opening several of them in a row. Error summaries are another problem: a log holds a string of messages, and a beginner cannot tell where the error is. Finding the cause usually comes down to whether you have hit the same problem before. If nobody in the office has hit that particular problem, even a strong engineer may not think of the root cause.

I started thinking about this when ChatGPT first appeared. The first wall was the form of the documentation itself. CST's help used to live in an Online Help directory, all HTML and CSS files, with information scattered across them. A single page with useful information was crude. Packing the whole directory into a zip and feeding it to an AI went past the context limit. I was using DeepSeek at the time, and it would not accept the archive at all.

![The Online Help directory, a flat folder of HTML, CSS and image files](images/03.webp)

Then, in the first half of this year, OpenClaw went viral, Skills stopped being a niche tool, and the AGENTS ecosystem matured. I had an AI write a retrieval Skill following my approach. The Skill goes straight into the Online Help directory and pieces information together from the HTML.

Then the absurd part happened.

## Then Dassault paved the road

I had just built the Skill and it worked well. After some tuning, the hit rate and the accuracy were both high. Just when I thought the story was about to end well, Dassault went and solved the problem properly:

![The CST Update Manager showing the SP4 update](images/04.webp)

Install CST 2026 SP4 or a later release or patch, and the installation's Documentation folder contains the complete help as PDFs. The Python Tutorial and Python Library material for scripting is in there too. You can pack the whole PDF directory, download it, and feed it straight to an AI.

![The Documentation folder containing the help as PDF files, including the Python Tutorial and Python Libraries](images/05.webp)

I had just finished building the wheel, and Dassault paved the road. The barrier to documentation retrieval dropped a lot. I had spent all that effort tuning a document retrieval Skill, and now I could only smile through my teeth.

That was not going to stand. I had to add more.

I distilled my own way of solving client problems into the Skill. Besides looking up documentation, it can now take the errors in a simulation log, dig into the docs, and try to find the cause and the fix. That lets it tell whether the error comes from a wrong software setting, an incorrect operation, or a niche scenario where the root cause is a bug that only you have hit.

What the Skill actually contains and how it works comes down to the process I use every day: reading the documentation to locate an error and the cause behind it.

## How the lookup works

The steps go like this.

### Step 1: Find the documentation

When I do this by hand, I open the CST help window, or open the local pages in a browser. An AI reading through a Skill has to locate the documentation directory first. In CST 2026 the help lives under Documentation in the installation directory. If you want to be safe, have the AI read the Online Help directory as well.

If we write the CST installation directory `C:\Program Files\CST Studio Suite 2026` as `~`, the paths to read are:

- `~\Documentation`, including the subdirectory `~\Documentation\Online Help PDF Documents`
- `~\Online Help`

### Step 2: Read the diagnostic information

When the software opens a `.cst` project file, it creates a folder with the same name. The model state and the operation record live there.

The core file is `ModelHistory.json`, the backing store for the History List in the GUI. Every operation from the empty model to the current state is recorded there. Modeling, materials, boundaries, ports, mesh and solver settings are all fixed as commands.

There are also log files in the `Result` directory. The simulation errors you see in the GUI Message window are written there.

Nobody normally looks at these files, but when a model goes wrong, most of the information you need is inside them.

### Step 3: Match the information

Then comes the match between the symptoms in the project and the prescriptions in the documentation. The AI takes the log, the History List and the user's question, and locates the relevant topics in a large help set. If the user has their own experience documents, those can go into the knowledge base too.

When several results come back, it ranks them and assigns weights. If it is not sure, it asks the user for more information, then adjusts the weights again.

That callback habit is mine as well. When I am unsure and the client has not sent the model, I ask one question, something like "did you use this setting here", and then go back to the documentation.

### Step 4: Produce the answer

The last step is the answer and the conclusion. The AI assembles the most likely cause and the related documents, states where the conclusion came from, and lists the specific reference pages.

![The skill's output with a solver table, a retrieval report and a list of source pages](images/06.webp)

Every answer should have a paper trail. If the user does not believe it, they can follow the source and check the help page themselves.

None of those four steps is specific to AI. Every one of them is part of a support engineer's normal day. The Skill fixes the four steps in place and lets the AI run the errands. It does not teach the AI any CST knowledge. The accompanying script only translates the judgments I make while reading documentation into steps an AI can execute.

### Step 5: Turn the process into a Skill

This is the part most people ask about, and it is actually not the most important part.

Building the Skill is not complicated.

First, write down the documentation lookup process and describe it to the AI in plain language. This is the foundation, and the outline is the four steps above.

Then find a Skill that creates Skills to generate a first version. Skill-creator is one example; tools like it are everywhere now.

The first version is basically unusable. Do not worry about that. Every useful tool starts out rough.

You test it against real engineering problems, one at a time, and correct it with your own engineering judgment. Watch how it thinks and which tools it calls. Did it retrieve the right documents? Did it produce the right answer? Three to five rounds of correction usually make it stable.

Finally, add your own preferences. If most of your work is antenna simulation, write that into the Skill: antenna questions need finer retrieval, give it as much antenna documentation and material as you have within your technical scope, and raise the weight of matching pages.

## The live demo

Talk is cheap. I shared my screen in the meeting and, with the client watching, opened a terminal and asked: "What solvers are available for CST high-frequency simulation?"

The terminal shows it working. It locates the documentation directory, runs the retrieval script, pages through the help files line by line, and prints which pages it called and which scripts it ran.

After a moment the answer came back: time domain, frequency domain, eigenmode, integral equation, multilayer, asymptotic. Six solvers, word for word what was in my training slides the week before.

![The skill answering a solver question in the terminal](images/07.webp)

The slides had been compiled from the help documentation in the first place. The AI retrieved from the same source, so of course the two matched.

An answer with retrieval and sources is more accurate than asking the AI directly. Without the documentation it can still answer, but it cannot tell you which version of the docs it relied on or whether the answer is trustworthy. In a blind answer, that part is unknowable.

After the demo I remembered a troubleshooting job from the week before.

A client sent over a model built by an engineer's colleague at another site. Some computers opened it. Others failed with an error saying the history list could not be loaded.

I asked them to send the model file over. The AI scanned `ModelHistory.json` and found a comment written in German letters, the kind with umlauts.

CST does not handle non-ASCII characters well, and its handling of Chinese is no better. If the history list or a material name contains a non-ASCII character, there is a chance the project will throw an error or crash.

I deleted the German comment, replaced it with plain English letters, and the model opened immediately. I sent the client the same instructions, and they cleared the fault on their side.

Faults that used to mean hours of frustration, the kind that only experience can diagnose, can now be narrowed down by an agent scanning the project files. A young engineer gets something close to the confidence of a senior specialist. That may be the real appeal of AI in industrial software.

## Beyond CST

Someone asked whether this only works for CST.

![The CST Studio Suite 2026 help entry point](images/08.webp)

This workflow is not limited to CST, and not limited to scientific computing software. Any industrial software that exposes its help documentation and gives you access to project files and logs can use the same approach. ANSYS HFSS, MATLAB, anything with a help manual. You swap the documentation and write the process the same way.

The hardest part of building a Skill is describing the process objectively. The judgments in an engineer's head, the "I know where to look" moves, are buried deep. You may not even notice they exist. Once you pull them apart, one turns out to be a scheduling problem, another a sequencing problem, and in the end all of it is a management problem.

By that point the client was asking about scripting and AI integration in general. The conversation had moved beyond CST itself.

After the meeting I kept thinking about those "I know where to look" judgments. They hide too deep in normal work. Building the Skill forced me to dig them out one by one and write them into a process. An AI can learn a process, but it cannot accumulate the experience that comes from falling into pitfalls. That kind of engineering experience still has to be earned by a person, then explained clearly and written down.

Writing it down is a reward in itself.

---

{{< zsxq-cta bullets="The CST-HELP skill itself, with the full decision tree|Checklists for turning a vague question into an agent-runnable task|Prompts that survive bad model output|The mistakes I made while writing my first skill" >}}
