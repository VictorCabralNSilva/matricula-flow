# Matrícula Flow

An access operations dashboard for a fictional education business. It reconciles payments, offers, enrollments, and community access, then gives operators a queue of cases they can review and resolve.

[Português](docs/README.pt-BR.md) · [Architecture notes](docs/ARQUITETURA.md) · [References](docs/REFERENCIAS.md)

![Matrícula Flow showing a failed enrollment that can be retried individually](docs/access-queue.png)

## Try it

**Requirements** — Node.js 18+ for the tests and Python 3.10+ to serve the app.

```sh
npm test
python -m http.server 3100 --bind 127.0.0.1 --directory public
```

Open [localhost:3100](http://127.0.0.1:3100). The browser demo uses synthetic CSV and webhook fixtures, an in-memory state, and a fixed simulation date.

1. Open **Pendências** and select **Campanha Especial**.
2. Confirm the access rule for platforms A, B, and C. Enable the simulated failure for Natalia and process the three enrollments.
3. Retry only Natalia. In **Histórico**, verify that Lara and Caio each have one attempt and Natalia has two.
4. Review Camila's refund. Simulate another active entitlement to preserve access, or simulate a complete check with no other entitlement to see the human approval step.
5. Replay a webhook in **Eventos** and check that it adds no duplicate access change.

## Architecture

```mermaid
flowchart LR
    A[Payment events and CSV fixtures] --> B[Normalize and reconcile]
    B --> C[Deterministic rules engine]
    D[Offers, profiles and entitlements] --> C
    C --> E[Exception queue and audit trail]
    C --> F[Verified facts]
    F --> G[Read-only support assistant]
    G --> H[Suggested reply for human review]
```

The JavaScript engine checks payment, identity, offer rules, validity, group membership, and overlapping entitlements. Its tests cover duplicate events, isolated retries, identity confirmation, and safeguards for refunds.

The browser assistant uses a Naive Bayes classifier and composes replies from verified facts. The optional local mode generates a reply with Qwen3 through llama.cpp. Access decisions stay with the rules engine. The assistant has no tools for changing access or sending messages.

![Matrícula Flow support assistant with the evidence and suggested reply visible](docs/support-assistant.png)

### Optional local model

Download a compatible [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases) and the [Qwen3-0.6B Q8 GGUF weights](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF). Store the model at `models/qwen.gguf`. Stop the static server before starting the local server on the same port.

```sh
llama-server -m models/qwen.gguf --host 127.0.0.1 --port 18752 -c 1536 -t 4 -ngl 0
```

In a second terminal:

```sh
python server.py
```

The Python server runs on loopback and uses a grammar to restrict model output to the case's allowed content. The model weights and binaries are downloaded separately.

## Scope

This is a portfolio prototype using synthetic data. The audit history lives in memory. A production version would need authenticated connectors and operator accounts, persistent idempotency keys and audit records, and a support knowledge base reviewed by the operations team. The project has no measured production outcomes.

Built by Victor Cabral.
