# AI Usage Disclosure — VoxTrace by APoRia

## 1. Declaration

Artificial intelligence tools have been used extensively throughout the research, planning, design, documentation and development of VoxTrace.

The project follows an AI-assisted software engineering workflow in which the team defines objectives, evaluates technical alternatives, directs implementation and takes responsibility for reviewing and validating the resulting system.

AI-generated material is not represented as independently human-written work.

## 2. AI Tools Used During Development

| AI Tool | Purpose |
|---|---|
| OpenAI ChatGPT | Concept refinement, architectural discussion, technical research assistance, system design refinement, documentation generation, implementation planning and repository review |
| Anthropic Claude | Coding assistance, generation of Azure Speech evaluation scripts, debugging, benchmark analysis, architectural review and identification of implementation gaps |
| Google Antigravity (Gemini) | Repository scaffolding, environment setup, generation and execution of live Azure Speech benchmark scripts (including the 12-language capability and scenario suites), documentation updates and Git workflow assistance |

Additional development tools will be disclosed as they are introduced.

## 3. Nature and Extent of AI Assistance

AI assistance has included:

- Refinement of the original project concept.
- Exploration of alternative system architectures.
- Research assistance regarding speech assessment APIs.
- Generation and refinement of technical documentation.
- Generation of source code and experimental test scripts.
- Assistance with debugging and error resolution.
- Interpretation and organisation of benchmark results.
- Identification of multilingual assessment limitations.
- Database and persistent memory architecture refinement.
- Agent interaction and orchestration design.
- Security, privacy and deployment planning.

Substantial portions of the documentation and initial experimental code have been generated with AI assistance.

## 4. Human Contributions

Human contributions include:

- Originating the project concept and defining its objectives.
- Selecting the hackathon problem statement.
- Making architectural and implementation decisions.
- Directing experiments and selecting evaluation scenarios.
- Reviewing technical alternatives suggested by AI.
- Determining system requirements and development priorities.
- Managing repository organisation and team collaboration.
- Reviewing, integrating and validating generated code.

The team remains responsible for the correctness, security, functionality and accuracy of all submitted work.

## 5. Runtime AI Services

The following AI services form part of the product itself:

| Service | Purpose | Status |
|---|---|---|
| Microsoft Azure AI Speech | Speech recognition, pronunciation assessment and synthetic speech generation for testing | Integrated and experimentally tested |
| OpenRouter-hosted LLMs | Model inference for the Assessment Memory Agent, User Memory Agent and Feedback LLM | Planned |
| Self-hosted open-weight models | Potential future independent inference and scalability | Proposed future extension |

Runtime model identifiers and providers will be documented once implementation and model selection are finalised.

## 6. Experimental Data Disclosure

The initial multilingual speech assessment benchmarks were conducted using synthetic speech generated through Azure Neural Text-to-Speech.

These experiments covered 12 language locales and evaluated:

- Baseline pronunciation assessment
- Deliberately altered pronunciation
- Word omissions
- Word insertions
- Slow speech and artificial pauses
- Repeated scoring consistency

These results do not represent validation on real human learners.

Human speech evaluation, real-world threshold calibration and broader user studies remain future validation tasks.

AI assistance in interpreting benchmark results does not replace empirical verification.

## 7. Responsible Development

The project aims to maintain:

- Transparent AI usage disclosure.
- Traceable development and contribution history.
- Separation of observed evidence and AI-generated inference.
- Protection of API credentials and learner data.
- User-controlled persistent memory.
- Honest reporting of implemented and proposed features.
- Compliance with applicable hackathon submission rules.

This disclosure will be updated as the project evolves.
