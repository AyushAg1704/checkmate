# Checkmate 2027 · Problem statement and setup

**Build a reusable Check that runs on every GitHub pull request through Chainguard Checks.** Pick a specific mistake worth catching before merge. A developer should be able to copy your `.chainguard/` folder into another repository, understand a failure, fix the offending change, and see the same Check pass. One Check is enough. Several can work together.

**The proof is one pull request during the hackathon.** Keep both the failing commit and the corrected commit visible. The organizers call this your *best save*. [Official challenge and FAQ](https://www.wemakedevs.org/hackathons/checkmate)

| Milestone | India Standard Time (UTC+05:30) |
| --- | --- |
| Hacking starts | Thursday, January 28, 2027 at 12:00 AM |
| Submission closes | Sunday, January 31, 2027 at 11:59 PM |

The event is online, free, and open worldwide. Early preparation is allowed. Submit before the [scheduled cutoff](https://www.wemakedevs.org/hackathons/checkmate/schedule). Late entries are ineligible.

## 1. Choose one main track

| Track | What to build | Example |
| --- | --- | --- |
| Build Your Own Check | Solve a recurring problem across projects. | Detect links to local guides broken by a file rename. |
| Keep Your Agent in Check | Catch a coding agent's mistakes or have the agent use Checks to correct its work. | Flag a test that an agent disabled while fixing a bug. |
| Secure Your Project with Checks | Identify a security risk before merge and explain the remedy. | Flag a dependency that introduces an install script and show what changed. |

All three tracks share the [same judging criteria](https://www.wemakedevs.org/hackathons/checkmate). The optional Firedrill competition is scored separately.

## 2. Register and check eligibility

1. Form a team of **1–4 people**. Each person can join one team. Each team submits one project.
2. Every member must use **Sign up for Chainguard Checks** on the [event page](https://www.wemakedevs.org/hackathons/checkmate). Create or join an organization, then copy **Organization UID** from **Settings** in the Chainguard Console. Teammates in the same organization can share this ID.
3. Each member selects **Apply** on WeMakeDevs and registers with the UID. Add teammates to the project when submitting.

Under the [event rules](https://www.wemakedevs.org/hackathons/checkmate/rules), an existing project needs substantial changes during the event. Describe the new work separately because only those changes are judged. Libraries, public APIs, datasets, and coding agents are allowed. Understand the code, credit any examples you extend, and explain what you added.

## 3. Set up GitHub and Chainguard on Windows

Use PowerShell and Git. If you already cloned this repository, open its root and skip to **Install and connect**.

### Clone the repository

Run these commands from the parent directory where you want to keep the project. If you need your own copy to push changes, fork the repository and use your fork's URL.

```powershell
git clone https://github.com/AyushAg1704/checkmate.git
Set-Location .\checkmate
```

### Install and connect

Install `chainctl` using the [Windows PowerShell instructions](https://www.chainguard.dev/docs/platform/chainctl-usage/how-to-install-chainctl). Put the executable in a directory on your `PATH`, outside the repository. If you already use Scoop, run `scoop install main/chainctl` instead.

```powershell
git remote -v
chainctl version
```

Confirm that `origin` points to the intended GitHub repository and `chainctl` is version 0.2.386 or newer. For email and password sign-in, run `chainctl config set default.social-login email` first.

Run `chainctl develop init` from the repository root. Select the GitHub account that owns the repository and grant the Chainguard GitHub App access to it. See [Chainguard's setup guide](https://www.chainguard.dev/docs/chainguard/checks/getting-started).

### Verify the connection with a first pull request

Run `git switch -c setup/first-check`. For a new project, create `.chainguard/ci.yaml` with this content. Preserve any existing configuration if you are adding to a project.

```yaml
version: 1
environment: {}
checks:
  list-files:
    cmd: ls -la
```

Run `chainctl checks validate .` from the repository root. This checks the configuration without executing the job. Resolve any errors before pushing.

```powershell
git add .chainguard/ci.yaml
git commit -m "Verify Chainguard pull request integration"
git push -u origin setup/first-check
```

Open a pull request on GitHub. In **Checks**, look for **Chainguard Checks (presubmit)** and confirm that `list-files` passed. This only proves the integration works. Replace it with your own Check. If no run appears, check the App's repository access and the `.yaml` extension, then consult [troubleshooting](https://www.chainguard.dev/docs/chainguard/checks/troubleshooting).

## 4. Build and test the Check

Keep the workflow and any helper scripts together under `.chainguard/`. Each run starts in a fresh virtual machine. List required tools under `environment.packages`. Use `cmd` for a direct command, `script` for shell logic, or `steps` for a sequence. Leave networking disabled unless required, then list only necessary hosts under the Check's `network.egress`. See the [configuration reference](https://www.chainguard.dev/docs/chainguard/checks/configuration) and [example workflows](https://github.com/erikaheidi/checks-examples).

| Test case | Expected result |
| --- | --- |
| Pull request introduces the target mistake | Fail with a file, line, reason, and specific correction. |
| A later commit fixes the mistake | Pass with the detection rule unchanged. |
| Valid change or no applicable files | Pass quietly. |
| A required tool fails to start | Report the execution error so a broken scan cannot look successful. |
| Another developer installs the Check in a second repository using only the README | Reproduce the results without relying on local paths or undeclared tools. |

### Record the best save

During the event, open a pull request containing a reproducible mistake. For example, rename a guide but leave its old link in the README. Save the failed run, update the link on the **same branch**, and push again. Save the passing run and link the pull request in your README. Disclose any deliberately planted mistake.

Read the failed step on GitHub or run `chainctl checks failures .` with the failing commit checked out and appropriate organization access. A setup error, merge conflict, lucky rerun, or weakened rule does not count as a save. [CLI reference](https://www.chainguard.dev/docs/platform/chainctl/chainctl-docs/chainctl_checks_failures)

Use synthetic examples. Keep credentials and personal data out of commits, logs, and videos. Limit any security demonstration to harmless activity in your own repository.

## 5. Prepare for judging

| Criterion | Points | Evidence to show |
| --- | ---: | --- |
| Usefulness | 30 | Who encounters the problem and what the Check prevents |
| Ease of reuse | 20 | A second installation using just the README |
| Implementation quality | 20 | Correct outcomes, helpful diagnostics, minimal network access |
| Originality | 20 | What your approach adds beyond existing examples |
| Demo clarity | 10 | The failing change, fix, and passing result on one PR |

Judges try leading entries in an unfamiliar repository. Ties are resolved by usefulness, then originality. [Official scorecard](https://www.wemakedevs.org/hackathons/checkmate)

### Optional Firedrill entry

For an app you own or have permission to test, give AI users one goal and use test data and simulated payments. Capture where someone gets stuck, fix the problem, and repeat the scenario with the same users. Review the replay for sensitive content. Include a publicly accessible results link or exported PDF with the main entry. [Firedrill setup and credits](https://www.wemakedevs.org/hackathons/checkmate/resources) · [Firedrill guide](https://firedrill.run/hacker-docs)

## 6. Submission checklist

- [ ] Public GitHub repository containing at least one working Chainguard Check under `.chainguard/`.
- [ ] `README.md` describing the audience, rule, installation, configuration, network access, examples, and credits.
- [ ] Open-source `LICENSE`, such as MIT or Apache-2.0. Agree on ownership with teammates.
- [ ] Best-save PR link from the event with both outcomes visible.
- [ ] Demo video of **3 minutes or less** showing who benefits, the failure, the fix, the pass, and how to reuse the Check.
- [ ] Brief feedback on what worked well in Chainguard Checks and what was difficult.
- [ ] One main track, team members, and a summary of new work if extending an existing project.
- [ ] Firedrill evidence if entering the optional side track.
- [ ] Open the repository, PR, video, and any shared results in a private browser window to verify access.

Review the [submission requirements](https://www.wemakedevs.org/hackathons/checkmate), [rules](https://www.wemakedevs.org/hackathons/checkmate/rules), and [code of conduct](https://www.wemakedevs.org/coc) before submitting.
