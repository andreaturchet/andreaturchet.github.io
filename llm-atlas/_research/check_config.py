#!/usr/bin/env python3
"""Compare the hand-written architecture numbers (arch.json) with official config.json files.

Usage: python3 -I check_config.py   → writes report-config.md
"""
import argparse, json, os, re, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
CACHE = os.path.join(HERE, 'cache', 'configs'); os.makedirs(CACHE, exist_ok=True)

def config_url(mid):
    p = os.path.join(HERE, 'models', mid + '.json')
    if not os.path.exists(p): return None
    d = json.load(open(p))
    cands = [d.get('links', {}).get('config', '')] + [v.get('url', '') for v in (d.get('arch_sources') or {}).values() if isinstance(v, dict)]
    for u in cands:
        if u and u.endswith('config.json') and 'huggingface.co' in u:
            return re.sub(r'/(blob|resolve)/', '/raw/', u)
    return None

def fetch(u, cached_only=False):
    f = os.path.join(CACHE, re.sub(r'\W+', '_', u)[-120:])
    if os.path.exists(f): return json.load(open(f))
    if cached_only: raise FileNotFoundError(f)
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=30) as r:
        data = json.loads(r.read().decode())
    json.dump(data, open(f, 'w'))
    return data

def flat(c):
    out = dict(c)
    for k in ('text_config', 'llm_config', 'language_config'):
        if isinstance(c.get(k), dict): out.update(c[k])
    if isinstance(out.get('loop_config'), dict):   # Inkling 2: the looped range sits in a nested block
        out.update({'loop_' + k: v for k, v in out['loop_config'].items()})
    return out

FIELDS = {  # ours → candidate config keys
    'd': ['hidden_size', 'd_model', 'n_embd', 'embedding_dim'],
    'vocab': ['vocab_size'],
    'tied': ['tie_word_embeddings'],
    'passes': ['total_ut_steps', 'loop_num_passes'],
    'identity': ['zero_expert_num'],
    'expertLatent': ['moe_latent_size', 'latent_dim'],
    'nLayers': ['num_hidden_layers', 'n_layer', 'num_layers', 'num_blocks'],
    'heads': ['num_attention_heads', 'n_head', 'num_heads'],
    'kvHeads': ['num_key_value_heads'],
    'headDim': ['head_dim'],
    'window': ['sliding_window', 'sliding_window_size'],
    'latent': ['kv_lora_rank'], 'qLatent': ['q_lora_rank'], 'ropeDim': ['qk_rope_head_dim'],
    'experts': ['n_routed_experts', 'num_experts', 'num_local_experts', 'moe_num_experts', 'n_experts'],
    'active': ['num_experts_per_tok', 'num_experts_per_token', 'moe_topk'],
    'shared': ['n_shared_experts', 'num_shared_experts', 'shared_experts'],
    'expertHidden': ['moe_intermediate_size', 'expert_intermediate_size'],
    'hidden': ['intermediate_size', 'n_inner', 'ffn_hidden_size'],
}

def expand(a):
    return [layer for section in a['layers']
            for _ in range(section.get('repeat', 1))
            for layer in section.get('unit', [section])
            for _ in range(layer.get('n', 1))]

def pattern_checks(a, c):
    layers = expand(a)
    mixers = [a['mixers'][layer['mix']] for layer in layers]
    if 'hybrid_override_pattern' in c:
        symbols = {'mamba2': 'M', 'gqa': '*'}
        yield 'hybrid layer order', ''.join(symbols[m['type']] + ('E' if l['ffn'] == 'moe' else '') for l, m in zip(layers, mixers)), c['hybrid_override_pattern']
    if 'attn_res_block_size' in c:
        yield 'residual group size', a.get('residualGroupSize'), c['attn_res_block_size']
    if 'n_layers_per_attn_res_block' in c:
        yield 'residual group size', a.get('residualGroupSize'), c['n_layers_per_attn_res_block']
    if 'loop_core_start' in c:
        loop = a.get('loop') or {}
        yield 'looped layer range', [loop.get('start'), loop.get('end')], [c['loop_core_start'], c['loop_core_end']]
    if 'local_layer_ids' in c:
        yield 'sliding-window positions', [i for i, m in enumerate(mixers) if m.get('window')], c['local_layer_ids']
    if 'loop_core_start' in c and 'intermediate_size' in c and not a['ffn'].get('dense'):
        yield 'expert hidden width', a['ffn']['moe'].get('expertHidden'), c['intermediate_size']
    if 'first_k_dense_replace' in c:
        yield 'dense FFN positions', [i for i, l in enumerate(layers) if l['ffn'] == 'dense'], list(range(c['first_k_dense_replace']))
    if 'attn_layer_period' in c:
        yield 'attention positions', [i for i, m in enumerate(mixers) if m['type'] == 'gqa'], list(range(c['attn_layer_offset'], len(layers), c['attn_layer_period']))
    if 'expert_layer_period' in c:
        yield 'expert positions', [i for i, l in enumerate(layers) if l['ffn'] == 'moe'], list(range(c['expert_layer_offset'], len(layers), c['expert_layer_period']))
    if 'global_every' in c:
        yield 'global attention positions', [i for i, m in enumerate(mixers, 1) if not m.get('window')], list(range(c['global_every'], len(layers) + 1, c['global_every']))
    if 'global_kv_heads' in c or 'num_global_key_value_heads' in c:
        global_mixer = a['mixers']['global']
        yield 'global KV heads', global_mixer['kvHeads'], c.get('global_kv_heads', c.get('num_global_key_value_heads'))
        if 'global_head_dim' in c:
            yield 'global head width', global_mixer['headDim'], c['global_head_dim']
        if 'attention_k_eq_v' in c:
            yield 'shared global KV projection', bool(global_mixer.get('sharedKVProjection')), c['attention_k_eq_v']
    if 'linear_num_key_heads' in c:
        recurrent = next(m for m in mixers if m['type'] == 'deltanet')
        yield 'recurrent key heads', recurrent['qkHeads'], c['linear_num_key_heads']
        yield 'recurrent value heads', recurrent['vHeads'], c['linear_num_value_heads']
    if 'full_attention_interval' in c:
        interval = c['full_attention_interval']
        yield 'softmax attention positions', [i for i, m in enumerate(mixers, 1) if m['type'] != 'deltanet'], list(range(interval, len(layers) + 1, interval))
    if 'indexer_types' in c:
        yield 'indexer order', ['shared' if m.get('reuseIndex') else 'full' for m in mixers], c['indexer_types']
    if 'full_attn_layers' in c.get('linear_attn_config', {}):
        yield 'full-attention positions', [i for i, m in enumerate(mixers, 1) if m['type'] == 'mla'], c['linear_attn_config']['full_attn_layers']
    if 'attn_type_list' in c:
        yield 'linear/full attention order', [int(m['type'] != 'lightning') for m in mixers], c['attn_type_list']
    if 'layer_types' in c:
        kinds = {'deltanet': 'linear_attention', 'swa': 'sliding_attention'}
        yield 'attention layer order', [kinds.get(m['type'], 'full_attention') for m in mixers], c['layer_types']
    if 'compress_ratios' in c:
        start = (a.get('encoder') or {}).get('layers', 0)
        yield 'decoder compression schedule', [m['compress'] for m in mixers], c['compress_ratios'][start:c['num_hidden_layers']]
    if (a['ffn'].get('moe') or {}).get('placement') == 'shortcut':
        expected = [('start', 'dense'), ('merge', 'dense')] * c['num_layers']
        yield 'two dense sublayers per shortcut', [(l.get('shortcut'), l['ffn']) for l in layers], expected

def ours(a):
    mixers = list(a['mixers'].values())
    attn = next((m for m in mixers if m.get('heads') and m.get('type') not in ('deltanet', 'kda', 'mamba', 'mamba2', 'lightning', 'mlstm')), {})
    layers = expand(a)
    n = len(layers)
    if a.get('separateFfnLayers'):
        n += sum(l['ffn'] == 'moe' for l in layers)
    elif (a['ffn'].get('moe') or {}).get('placement') == 'shortcut':
        n = sum(l.get('shortcut') == 'start' for l in layers)
    elif a.get('encoder'):
        n += a['encoder']['layers']
    moe, dense = a['ffn'].get('moe') or {}, a['ffn'].get('dense') or {}
    return {'d': a.get('d'), 'vocab': a.get('vocab'), 'tied': a.get('tied'),
            'passes': (a.get('loop') or {}).get('passes'), 'expertLatent': moe.get('latent'), 'identity': moe.get('identity'), 'nLayers': n, 'heads': attn.get('heads'), 'kvHeads': attn.get('kvHeads'), 'headDim': attn.get('headDim'),
            'window': next((m.get('window') for m in mixers if m.get('window')), None), 'latent': attn.get('latent'), 'qLatent': attn.get('qLatent'), 'ropeDim': attn.get('ropeDim'),
            'experts': moe.get('experts'), 'active': moe.get('active'), 'shared': moe.get('shared'), 'expertHidden': moe.get('expertHidden'), 'hidden': dense.get('hidden')}

# Reference values transcribed from the published tables. Llama 3's April release
# card gives its training context; the July architecture table also covers 3.1.
PUBLISHED = {
    'transformer': [
        ('[Table 3, big; §3.1](https://arxiv.org/html/1706.03762v7)', {
            'encoderLayers': 6, 'decoderLayers': 6, 'd': 1024, 'hidden': 4096, 'heads': 16, 'headDim': 64}),
    ],
    'gpt3': [
        ('[Table 2.1](https://arxiv.org/pdf/2005.14165#page=8)', {
            'decoderLayers': 96, 'd': 12288, 'heads': 96, 'headDim': 128, 'ctx': 2048}),
    ],
    'llama3-8b': [
        ('[Table 3, 8B](https://arxiv.org/html/2407.21783v3)', {
            'decoderLayers': 32, 'd': 4096, 'hidden': 14336, 'heads': 32, 'kvHeads': 8}),
        ('[April release model card](https://github.com/meta-llama/llama3/blob/main/MODEL_CARD.md)', {'ctx': 8192}),
    ],
}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cached-only', action='store_true')
    args = parser.parse_args()
    comparisons_failed = False
    A = json.load(open(os.path.join(HERE, 'arch.json')))
    published = json.load(open(os.path.join(HERE, '..', 'data', 'models.json')))
    runtime = {model['id']: model['arch'] for model in published}
    if len(runtime) != len(published) or runtime != {mid: base['arch'] for mid, base in A.items()}:
        raise SystemExit('Runtime model architectures differ from the research records.')
    lines = []
    for mid, base in A.items():
        u = config_url(mid)
        if not u:
            lines.append(f'### {mid}: no config.json (numbers from the paper)'); continue
        try:
            c = flat(fetch(u, args.cached_only))
        except FileNotFoundError:
            lines.append(f'### {mid}: configuration unavailable in the local cache ({u})'); continue
        except Exception as e:
            lines.append(f'### {mid}: config unreachable ({e.__class__.__name__}) {u}'); continue
        mine, diffs, same = ours(base['arch']), [], 0
        for k, keys in FIELDS.items():
            v = mine.get(k)
            if v is None: continue
            cv = next((c[x] for x in keys if x in c and c[x] is not None), None)
            if cv is None: continue
            if isinstance(cv, list): cv = cv[0] if cv else None
            if k == 'ropeDim' and c.get('mla_use_nope'): cv = 0
            if cv == v: same += 1
            else: diffs.append(f'  - {k}: ours {v} vs config {cv}')
        for name, actual, expected in pattern_checks(base['arch'], c):
            if actual == expected: same += 1
            else: diffs.append(f'  - {name}: atlas {actual} vs config {expected}')
        comparisons_failed |= bool(diffs)
        lines.append(f'### {mid}: {same} match, {len(diffs)} differ  ({u})')
        lines += diffs
    lines.extend(['', '## Published architecture tables and release cards', ''])
    for mid, references in PUBLISHED.items():
        a = runtime[mid]
        actual = dict(ours(a), decoderLayers=len(expand(a)), encoderLayers=(a.get('encoder') or {}).get('layers'), ctx=a.get('ctx'))
        for source, expected in references:
            differences = [f'{k}: atlas {actual[k]} vs source {v}' for k, v in expected.items() if actual[k] != v]
            comparisons_failed |= bool(differences)
            lines.append(f"- {mid} · {source} · {len(expected) - len(differences)} of {len(expected)} fields match ({', '.join(expected)})")
            lines.extend('  - ' + d for d in differences)
    open(os.path.join(HERE, 'report-config.md'), 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    return int(comparisons_failed)

if __name__ == '__main__':
    raise SystemExit(main())
