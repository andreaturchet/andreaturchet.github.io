# Atlas of LLM Architectures

An interactive reference documenting how large language models are built, linking structural specifications to visual explanations of their underlying mechanisms.

## Architecture structure

**Family**:
The primary structural category of a language model: Dense, Mixture of experts, Hybrid, Recurrent, Looped, or Encoder-decoder. When a model combines traits, its **Family** reflects its most distinctive structural trait.
_Avoid_: Architecture, model type

**Layer**:
One distinct set of learned weights counted in a model's published configuration.
_Avoid_: Drawn row, stack step

**Block**:
One horizontal unit drawn in the model stack, pairing a **Token mixer** with its accompanying **Feed-forward** sub-layer when both belong to the same residual step. A single **Block** may correspond to one **Layer**, two separate **Layer**s, or a coupled pair depending on the model.
_Avoid_: Weight layer (when describing drawn rows)

**Pass**:
One traversal of a token through a repeated range of **Layer**s in a looped model. The total **Applications** equal the unlooped **Layer**s plus the repeated **Layer**s multiplied by the number of **Pass**es.
_Avoid_: Cycle, depth (unqualified)

**Token mixer**:
The sub-layer in a **Block** where a token exchanges information with other positions, such as full self-attention, sliding-window attention, latent or compressed attention, sparse attention, linear attention, state-space scans, or short convolutions.
_Avoid_: Attention (as a blanket label for fixed-state or convolutional mixers)

**Feed-forward**:
The per-token sub-layer in a **Block** that transforms each position independently, either as a dense network or as a routed mixture of experts.
_Avoid_: MLP (in user-facing labels)

## Memory and decoding

**KV cache**:
Per-token key and value tensors (or compressed latents) retained from earlier positions so later decoding steps can attend to them without recomputation.

**Fixed-size state**:
A constant-size recurrent summary carried from one token to the next by linear-attention or state-space **Token mixer**s, independent of sequence length.
_Avoid_: Cache, KV state

**Multi-token prediction (MTP)**:
Auxiliary prediction modules trained jointly with the main trunk to forecast tokens beyond the immediate next position, supplying a denser training signal and optional speculative drafts.
_Avoid_: Standalone drafter

**Speculative drafter**:
A separate companion draft head or small model shipped alongside the backbone weights solely to propose candidate tokens during inference-time speculative decoding.
_Avoid_: Multi-token prediction, MTP

## Editorial taxonomy

**Limit**:
One of the four scaling bottlenecks of the 2017 Transformer addressed by modern designs: Attention cost, Cache size, Weights versus work, and Order and signal flow.
_Avoid_: Category, problem bucket

**Mechanism**:
A reusable architectural technique explained in its own atlas chapter, addressing one or more **Limit**s and linked bidirectionally to every model that uses it.

**Milestone**:
A documented historical attribution recording whether a model introduced a **Mechanism** with measured effect or made an existing **Mechanism** mainstream, together with later models that adopted it.
_Avoid_: Flag, discovery
