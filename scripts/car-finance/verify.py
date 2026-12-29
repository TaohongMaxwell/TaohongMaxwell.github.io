# -*- coding: utf-8 -*-
"""car-finance 数据自检脚本（data/car-finance/ 目录结构）。

用法（在站点根目录执行）：
    python scripts/car-finance/verify.py

输出 PASS / WARN / FAIL 列表与品牌覆盖率；有 FAIL 时退出码为 1（不要提交/发布）。
WARN 不阻塞，但必须逐条写进刷新变更摘要，交 Maxwell 决定是否处理。
依赖：python3 + PyYAML。

规则来源：data/car-finance/schema.json（字段契约）+ _docs/car-finance/02-schema.md + README.md。
本脚本随数据资产一起进 git（scripts/car-finance/），CI 构建前运行。
"""
import datetime
import json
import os
import re
import sys
from collections import Counter
from urllib.parse import urlparse

import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATA_DIR = os.path.join(ROOT, "data", "car-finance")
SCHEMA = os.path.join(DATA_DIR, "schema.json")
META = os.path.join(DATA_DIR, "meta.yaml")
BRANDS = os.path.join(DATA_DIR, "brands.yaml")
POLICIES = os.path.join(DATA_DIR, "policies.yaml")
CATALOG = os.path.join(DATA_DIR, "catalog")
JS_DATA = os.path.join(ROOT, "assets", "js", "car-finance-data.js")

PASS, WARN, FAIL, INFO = [], [], [], []


def ok(msg):
    PASS.append(msg)


def warn(msg):
    WARN.append(msg)


def fail(msg):
    FAIL.append(msg)


def info(msg):
    INFO.append(msg)


def is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def valid_date(s):
    if not isinstance(s, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return False
    try:
        datetime.date.fromisoformat(s)
        return True
    except ValueError:
        return False


def load_yaml(path):
    try:
        with open(path, encoding="utf-8") as f:
            return yaml.safe_load(f)
    except Exception as e:  # noqa: BLE001
        fail(f"无法读取 {os.path.relpath(path, ROOT)}: {e}")
        return None


# ---------- 通用字段校验（由 schema.json 驱动） ----------

def check_bounds(tag, v, spec, where):
    if "min" in spec and v < spec["min"]:
        fail(f"{where}: {tag} = {v!r} 小于最小值 {spec['min']}")
    if "gt" in spec and v <= spec["gt"]:
        fail(f"{where}: {tag} = {v!r} 必须大于 {spec['gt']}")
    if "max" in spec and v > spec["max"]:
        fail(f"{where}: {tag} = {v!r} 大于最大值 {spec['max']}")


def check_value(tag, v, spec, where):
    t = spec.get("type")
    if v is None:
        if spec.get("nullable"):
            return
        fail(f"{where}: {tag} 不能为 null")
        return
    if t == "string":
        if not isinstance(v, str):
            fail(f"{where}: {tag} 必须为字符串，当前 {v!r}")
            return
        if spec.get("nonempty") and not v.strip():
            fail(f"{where}: {tag} 不能为空字符串")
        pat = spec.get("pattern")
        if pat and not re.fullmatch(pat, v):
            fail(f"{where}: {tag} = {v!r} 不符合格式 {pat}")
    elif t == "slug":
        if not isinstance(v, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]*", v):
            fail(f"{where}: {tag} 只允许小写字母/数字/连字符: {v!r}")
    elif t == "integer":
        if not is_int(v):
            fail(f"{where}: {tag} 必须为整数，当前 {v!r}")
            return
        check_bounds(tag, v, spec, where)
    elif t == "number":
        if not is_num(v):
            fail(f"{where}: {tag} 必须为数字，当前 {v!r}")
            return
        check_bounds(tag, v, spec, where)
    elif t == "boolean":
        if not isinstance(v, bool):
            fail(f"{where}: {tag} 必须为 true/false，当前 {v!r}")
    elif t == "date":
        if not valid_date(v):
            fail(f"{where}: {tag} 不是 YYYY-MM-DD 日期: {v!r}")
    elif t == "date_or_month":
        good_day = valid_date(v)
        good_month = isinstance(v, str) and re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", v) is not None
        if not (good_day or good_month):
            fail(f"{where}: {tag} 不是 YYYY-MM-DD / YYYY-MM: {v!r}")
    elif t == "https_url":
        if not isinstance(v, str) or not v.startswith("https://") or " " in v:
            fail(f"{where}: {tag} 必须是 https 链接: {v!r}")
    elif t == "enum":
        if v not in spec.get("enum", []):
            fail(f"{where}: {tag} 必须是 {spec.get('enum')} 之一，当前 {v!r}")
    elif t == "size_mm":
        if not (isinstance(v, dict) and set(v.keys()) == {"length", "width", "height"}
                and all(is_int(v[k]) and v[k] > 0 for k in ("length", "width", "height"))):
            fail(f"{where}: {tag} 必须为 {{length, width, height}} 正整数对象: {v!r}")
    elif t == "curb_kg":
        if is_int(v):
            if v <= 0:
                fail(f"{where}: {tag} 必须为正整数")
        elif isinstance(v, dict):
            if (set(v.keys()) != {"min", "max"} or not all(is_int(v[k]) and v[k] > 0 for k in ("min", "max"))
                    or v["min"] > v["max"]):
                fail(f"{where}: {tag} 区间必须为 {{min, max}} 且 0 < min <= max: {v!r}")
        else:
            fail(f"{where}: {tag} 必须为整数或 {{min, max}}，当前 {v!r}")
    elif t == "extra_specs":
        if not isinstance(v, dict):
            fail(f"{where}: {tag} 必须为对象")
            return
        for k, x in v.items():
            if not isinstance(k, str) or not k.strip():
                fail(f"{where}: {tag} 键必须为非空字符串")
            if isinstance(x, list):
                if not all(isinstance(i, (str, int, float, bool)) for i in x):
                    fail(f"{where}: {tag}.{k} 数组元素只能为标量")
            elif x is not None and not isinstance(x, (str, int, float, bool)):
                fail(f"{where}: {tag}.{k} 只能为标量或标量数组")
    elif t == "policy_compliance":
        if not isinstance(v, dict):
            fail(f"{where}: {tag} 必须为对象（policy id → 符合状态）")
            return
        if not v:
            fail(f"{where}: {tag} 不能为空对象")
        for pid, rec in v.items():
            w = f"{where}.{tag}.{pid}"
            if not isinstance(pid, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]*", pid):
                fail(f"{w}: 键必须为 policy id（小写字母 / 数字 / 连字符）")
                continue
            if not isinstance(rec, dict):
                fail(f"{w}: 必须为对象 {{status, basis, source, verified_at}}")
                continue
            for k in rec:
                if k not in ("status", "basis", "source", "verified_at"):
                    fail(f"{w}: 未知字段 {k}")
            for k in ("status", "basis", "verified_at"):
                if k not in rec:
                    fail(f"{w}: 缺少字段 {k}")
            if "status" in rec and rec.get("status") not in ("met", "not_met", "unverified"):
                fail(f"{w}: status 必须是 met / not_met / unverified 之一，当前 {rec.get('status')!r}")
            if "basis" in rec and (not isinstance(rec.get("basis"), str) or not rec["basis"].strip()):
                fail(f"{w}: basis 必须为非空字符串")
            s = rec.get("source")
            if s is not None and (not isinstance(s, str) or not s.startswith("https://") or " " in s):
                fail(f"{w}: source 必须为 https 链接或 null: {s!r}")
            if "verified_at" in rec and not valid_date(rec.get("verified_at")):
                fail(f"{w}: verified_at 不是 YYYY-MM-DD 日期: {rec.get('verified_at')!r}")
    elif t == "array":
        if not isinstance(v, list):
            fail(f"{where}: {tag} 必须为数组，当前 {v!r}")
            return
        if spec.get("nonempty_items") and not v:
            fail(f"{where}: {tag} 不能为空数组")
        item = spec.get("item")
        if item:
            if "entity" in item:
                ent = SCHEMA["entities"][item["entity"]]
                for i, x in enumerate(v):
                    validate_entity(f"{where}.{tag}[{i}]", x, ent, item["entity"])
            else:
                for i, x in enumerate(v):
                    check_value(f"{tag}[{i}]", x, item, where)
    else:
        fail(f"{where}: {tag} 的类型 {t!r} 未在 verify.py 中实现")


def validate_entity(where, obj, ent, entity_name, allowed_extra=()):
    """按 schema 校验一个实体对象：必填 / 类型 / 未知字段。"""
    if not isinstance(obj, dict):
        fail(f"{where}: {entity_name} 必须为对象")
        return
    fields = ent["fields"]
    for k, spec in fields.items():
        if k not in obj:
            if spec.get("required"):
                fail(f"{where}: 缺少字段 {k}")
        else:
            check_value(k, obj[k], spec, where)
    for k in obj:
        if k not in fields and k not in allowed_extra:
            fail(f"{where}: 未知字段 {k}")


def main():
    global SCHEMA
    with open(SCHEMA, encoding="utf-8") as f:
        SCHEMA = json.load(f)
    E = SCHEMA["entities"]
    for name in ("meta", "brand", "series", "model", "scheme", "phase", "policy", "battery_mode"):
        if name not in E:
            fail(f"schema.json 缺少实体 {name}")
    if FAIL:
        return finish([])

    # ---------- meta ----------
    meta = load_yaml(META)
    if meta is None:
        return finish([])
    validate_entity("meta.yaml", meta, E["meta"], "meta")
    if isinstance(meta, dict) and meta.get("schema_version") != SCHEMA["schema_version"]:
        fail(f"meta.yaml schema_version={meta.get('schema_version')!r} 与 schema.json {SCHEMA['schema_version']} 不一致")
    if isinstance(meta, dict):
        for k in ("snapshot_date", "valid_until", "sales_month", "sales_source", "source_sites"):
            if k not in meta:
                fail(f"meta.yaml 缺少 {k}")

    # ---------- brands ----------
    bdata = load_yaml(BRANDS)
    if not isinstance(bdata, dict) or not isinstance(bdata.get("brands"), list):
        fail("brands.yaml 必须是 {brands: [...]}")
        return finish([])
    for k in bdata:
        if k != "brands":
            fail(f"brands.yaml 未知顶层键 {k}")
    brands = bdata["brands"]
    for i, b in enumerate(brands):
        validate_entity(f"brands.yaml brands[{i}]", b, E["brand"], "brand")
    brand_ids = [b.get("id") for b in brands if isinstance(b, dict)]
    if len(brand_ids) != len(set(brand_ids)):
        fail("brands.yaml 品牌 id 有重复")
    for b in brands:
        if isinstance(b, dict) and b.get("expected_configs") is not None and b.get("expected_configs_basis") not in ("exact", "approx"):
            fail(f"brands.yaml {b.get('id')}: 填了 expected_configs 时 expected_configs_basis 必须为 exact 或 approx")
    active_brands = [b for b in brands if isinstance(b, dict) and b.get("status") == "active"]
    active_ids = [b["id"] for b in active_brands]
    if not active_brands:
        fail("brands.yaml 没有 status=active 的品牌")
    for b in active_brands:
        if b.get("channel") not in ("direct", "mixed", "dealer"):
            fail(f"brands.yaml {b.get('id')}: active 品牌必须填 channel（direct / mixed / dealer）")
        if b.get("channel") == "direct" and b.get("unified_price") is not True:
            fail(f"brands.yaml {b.get('id')}: channel=direct 的品牌 unified_price 应为 true（官网统一售价）")

    # ---------- policies ----------
    pdata = load_yaml(POLICIES)
    policy_ids = set()
    compliance_policy_ids = set()
    if not isinstance(pdata, dict) or not isinstance(pdata.get("policies"), list):
        fail("policies.yaml 必须是 {policies: [...]}")
    else:
        for k in pdata:
            if k != "policies":
                fail(f"policies.yaml 未知顶层键 {k}")
        pids = []
        for i, pol in enumerate(pdata["policies"]):
            validate_entity(f"policies.yaml policies[{i}]", pol, E["policy"], "policy")
            if isinstance(pol, dict) and isinstance(pol.get("id"), str):
                pids.append(pol["id"])
                policy_ids.add(pol["id"])
                if pol.get("compliance") is True:
                    compliance_policy_ids.add(pol["id"])
        if len(pids) != len(set(pids)):
            fail("policies.yaml policy id 有重复")
    if not compliance_policy_ids:
        fail("policies.yaml 没有任何 compliance: true 的国标，页面「国标符合数量」会恒为 0")

    # ---------- catalog ----------
    if not os.path.isdir(CATALOG):
        fail("缺少 data/car-finance/catalog/ 目录")
        return finish([])
    cat_dirs = sorted(d for d in os.listdir(CATALOG) if os.path.isdir(os.path.join(CATALOG, d)))
    for d in cat_dirs:
        if d not in active_ids:
            fail(f"catalog/{d}: 不是 status=active 的品牌")
    for bid in active_ids:
        if bid not in cat_dirs:
            fail(f"brands.yaml 的品牌 {bid} 为 active，但缺少 catalog/{bid}/ 目录")

    series_schema = E["series"]
    model_schema = E["model"]
    series_fields = series_schema["fields"]
    overridable = set(series_schema.get("overridable", []))
    model_field_names = set(model_schema["fields"].keys())
    identity_series_keys = {"id", "name", "order"}

    resolved_models = []   # (brand, series_file, raw, resolved)
    collected = Counter()
    for bid in active_ids:
        if bid not in cat_dirs:
            continue
        brand = next(b for b in active_brands if b["id"] == bid)
        bdir = os.path.join(CATALOG, bid)
        files = sorted(f for f in os.listdir(bdir) if f.endswith(".yaml"))
        if not files:
            fail(f"catalog/{bid}/: 没有车系文件")
            continue
        orders = {}
        for fname in files:
            sid_from_file = fname[:-5]
            where = f"catalog/{bid}/{fname}"
            sfile = load_yaml(os.path.join(bdir, fname))
            if not isinstance(sfile, dict):
                fail(f"{where}: 必须是对象")
                continue
            series_obj = {k: v for k, v in sfile.items() if k != "models"}
            validate_entity(where, series_obj, series_schema, "series", allowed_extra=("models",))
            if sfile.get("id") != sid_from_file:
                fail(f"{where}: id={sfile.get('id')!r} 必须等于文件名 {sid_from_file!r}")
            order = sfile.get("order")
            if is_int(order):
                if order in orders:
                    fail(f"{where}: order={order} 与车系 {orders[order]} 重复")
                orders.setdefault(order, sid_from_file)
            models = sfile.get("models")
            if not isinstance(models, list) or not models:
                fail(f"{where}: models 不能为空")
                continue
            if not isinstance(sfile.get("id"), str) or not isinstance(sfile.get("name"), str):
                continue
            shared = {k: v for k, v in series_obj.items() if k not in identity_series_keys}
            for i, m in enumerate(models):
                mwhere = f"{where} models[{i}]"
                if not isinstance(m, dict):
                    fail(f"{mwhere}: 必须为对象")
                    continue
                # 原始配置字段校验：只允许 model 字段 + 车系可覆盖字段
                for k, spec in model_schema["fields"].items():
                    if k not in m:
                        if spec.get("required"):
                            fail(f"{mwhere}: 缺少字段 {k}")
                    else:
                        check_value(k, m[k], spec, mwhere)
                for k, v in m.items():
                    if k in model_field_names:
                        continue
                    if k in overridable and k in series_fields:
                        check_value(k, v, series_fields[k], mwhere)
                    else:
                        if k in ("sales", "brand", "series", "brand_id", "series_id", "spec_verify_status", "spec_collected_at"):
                            fail(f"{mwhere}: 配置级不允许出现字段 {k}（归属车系级）")
                        else:
                            fail(f"{mwhere}: 未知字段 {k}")
                # 解析：车系共享字段铺底，配置字段覆盖
                res = dict(shared)
                res.update(m)
                mid = m.get("id", "<no-id>")
                if not isinstance(res.get("schemes"), list):
                    fail(f"{mwhere} ({mid}): schemes 必须为数组（可为空数组）")
                elif not res["schemes"]:
                    note = res.get("finance_note")
                    if not isinstance(note, str) or not note.strip():
                        fail(f"{mwhere} ({mid}): schemes 为空时必须填写 finance_note 说明原因")
                for k in model_schema.get("resolved_required", []):
                    if k not in res:
                        fail(f"{mwhere} ({mid}): 解析后缺少字段 {k}（车系级与配置级都未提供）")
                # 解析后字段值校验（合并后应满足各自 schema）
                for k, v in res.items():
                    if k in model_field_names:
                        check_value(k, v, model_schema["fields"][k], f"{mwhere} ({mid}) 解析后")
                    elif k in series_fields and k not in identity_series_keys:
                        check_value(k, v, series_fields[k], f"{mwhere} ({mid}) 解析后")
                resolved = dict(res)
                resolved["brand"] = brand["name"]
                resolved["brand_id"] = brand["id"]
                resolved["series"] = sfile["name"]
                resolved["series_id"] = sfile["id"]
                resolved_models.append((brand, sfile, m, resolved))
                collected[brand["id"]] += 1

    # ---------- 身份、业务校验 ----------
    mids = [r["id"] for _, _, _, r in resolved_models if isinstance(r.get("id"), str)]
    if len(mids) != len(set(mids)):
        dup = [k for k, c in Counter(mids).items() if c > 1]
        fail(f"model id 有重复: {', '.join(dup)}")
    if not resolved_models:
        fail("没有任何车型数据")
        return finish([])

    for brand, sfile, raw, r in resolved_models:
        mid = r.get("id", "<no-id>")
        if is_num(r.get("price")) and is_num(r.get("list_price")) and r["list_price"] < r["price"]:
            fail(f"{mid}: list_price {r['list_price']} 必须 >= price {r['price']}")
        # extra_specs 可选；schemes 业务校验在下方统一做
        pc = r.get("policy_compliance")
        if isinstance(pc, dict):
            for pid in pc:
                if pid not in policy_ids:
                    fail(f"{mid}: policy_compliance 引用了 policies.yaml 中不存在的 id {pid!r}")
                elif pid not in compliance_policy_ids:
                    fail(f"{mid}: policy_compliance 引用了非国标政策 {pid!r}（policies.yaml 中 compliance 不为 true）")
    compliance_models = [r.get("id") for _, _, _, r in resolved_models if isinstance(r.get("policy_compliance"), dict)]
    if compliance_models:
        info(f"国标符合数据：{len(compliance_models)} 款车型（{', '.join(compliance_models)}）；可判定国标 {len(compliance_policy_ids)} 项")

    # 方案校验（与旧版一致的业务规则）
    schemes = [(r, s) for _, _, _, r in resolved_models for s in (r.get("schemes") or []) if isinstance(s, dict)]
    sids = [s.get("id") for _, s in schemes]
    if len(sids) != len(set(sids)):
        dup = [k for k, c in Counter(sids).items() if c > 1]
        fail(f"scheme id 有重复（要求全库唯一）: {', '.join(map(str, dup))}")
    for m, s in schemes:
        mid, sid = m.get("id"), s.get("id")
        tag = f"{mid}/{sid}"
        term = s.get("term")
        if not is_int(term) or term <= 0:
            continue
        if not isinstance(s.get("down"), int) or isinstance(s.get("down"), bool):
            continue
        phases = s.get("phases")
        if not isinstance(phases, list) or not phases:
            continue
        cover = [0] * (term + 1)
        bad = False
        for p in phases:
            if not isinstance(p, dict) or not all(is_int(p.get(k)) for k in ("from", "to", "m")):
                fail(f"{tag}: phase 字段必须为整数 from/to/m: {p!r}")
                bad = True
                continue
            if p["m"] < 0 or p["from"] < 1 or p["to"] > term or p["from"] > p["to"]:
                fail(f"{tag}: phase 越界或倒置: {p!r}")
                bad = True
                continue
            for i in range(p["from"], p["to"] + 1):
                cover[i] += 1
        if bad:
            continue
        if any(c == 0 for c in cover[1:]):
            fail(f"{tag}: phases 未覆盖 1..{term}（有空洞）")
        if any(c > 1 for c in cover[1:]):
            fail(f"{tag}: phases 有重叠月份")
        # valid_until 不得晚于 policy_period 结束日（WARN）；policy_period 为车系内方案活动期并集，
        # 个别方案（如融易购Plus）可早于该结束日
        m_period = re.search(r"至\s*(\d{4}-\d{2}-\d{2})", str(m.get("policy_period", "")))
        if m_period and s.get("valid_until") and str(s.get("valid_until")) > m_period.group(1):
            warn(f"{tag}: valid_until {s.get('valid_until')} 晚于 policy_period 结束日 {m_period.group(1)}")

    # 算术对账（WARN）
    for m, s in schemes:
        if not isinstance(s.get("term"), int) or not isinstance(s.get("down"), int):
            continue
        months = sum(p["m"] * (p["to"] - p["from"] + 1) for p in s.get("phases", [])
                     if isinstance(p, dict) and all(is_int(p.get(k)) for k in ("from", "to", "m")))
        total = s["down"] + months + (s.get("tail") or 0)
        price = m.get("price", 0)
        tol = max(100, s["term"] * 0.5)
        if is_num(price) and total < price - tol:
            warn(f"{m.get('id')}/{s.get('id')}: 还款合计 {total:,} 低于裸车价 {price:,}（差 {price - total:,}），请核对首付/月供/尾款")
        if is_num(s.get("interest")) and is_num(price):
            expect = price + s["interest"]
            diff = total - expect
            if abs(diff) > tol:
                warn(f"{m.get('id')}/{s.get('id')}: 首付+月供+尾款={total:,} 与 price+interest={expect:,} 差 {diff:+,}（容差 {tol:.0f}），请核对方案计价基准")

    # ---------- 默认 5 款（defaultIds 复算；五档 + 同车系不重复；与 assets/js/car-finance.js 的 defaultIds() 互为镜像，规则变更两处同步） ----------
    tiers = [[10, 15], [15, 20], [20, 25], [25, 35], [35, 999]]
    defaults = []
    used_series = set()
    ms = [r for _, _, _, r in resolved_models]
    for lo, hi in tiers:
        tier = [m for m in ms if is_num(m.get("price")) and lo * 10000 <= m["price"] < hi * 10000 and m.get("schemes")]
        groups = {}
        for m in tier:
            key = f"{m.get('brand')}|{m.get('series')}"
            g = groups.setdefault(key, {"sales": 0, "items": []})
            g["sales"] = max(g["sales"], m.get("sales") or 0)
            g["items"].append(m)
        ranked = sorted([(k, g) for k, g in groups.items() if g["sales"] > 0 and k not in used_series],
                        key=lambda kg: (-kg[1]["sales"], min(x["price"] for x in kg[1]["items"])))
        if ranked:
            used_series.add(ranked[0][0])
            defaults.append(sorted(ranked[0][1]["items"], key=lambda x: x["price"])[0]["id"])
        else:
            warn(f"价位档 {lo}–{hi} 万没有任何带 sales 的未选车系：「默认」按钮在该档会少选一款")
    if len(defaults) != 5:
        fail(f"defaultIds() 应返回 5 款，实际 {len(defaults)}：{defaults}")
    else:
        ok(f"defaultIds(): {', '.join(defaults)}")

    # 默认 5 款过期预警（WARN）：某款默认车型的全部方案最晚到期日距数据更新日不足 14 天（含已过期）
    snap = meta.get("snapshot_date") if isinstance(meta, dict) else None
    if valid_date(snap):
        snap_d = datetime.date.fromisoformat(snap)
        by_id = {m.get("id"): m for m in ms}
        for did in defaults:
            dm = by_id.get(did) or {}
            vus = sorted(str(s.get("valid_until")) for s in (dm.get("schemes") or [])
                         if isinstance(s, dict) and s.get("valid_until"))
            if vus and all(valid_date(v) for v in vus):
                latest = max(datetime.date.fromisoformat(v) for v in vus)
                days_left = (latest - snap_d).days
                if days_left < 14:
                    warn(f"默认 5 款车型 {did} 的全部方案最晚 {latest.isoformat()} 到期（距数据更新日 {snap} 仅 {days_left} 天）：请尽快刷新该车型方案，否则页面打开即显示过期提示")

    # meta.valid_until 应为全部方案 valid_until 的众数（并列取早）——机器守护（WARN）
    vus_all = [str(s.get("valid_until")) for _, s in schemes if isinstance(s, dict) and s.get("valid_until")]
    if vus_all and isinstance(meta, dict) and meta.get("valid_until"):
        cnt = Counter(vus_all)
        top = max(cnt.values())
        mode_date = min(v for v, c in cnt.items() if c == top)
        if str(meta.get("valid_until")) != mode_date:
            warn(f"meta.valid_until={meta.get('valid_until')} 与全部方案 valid_until 众数 {mode_date}（{top}/{len(vus_all)} 条）不一致；按 SOP 应取众数（并列取早）")

    # ---------- linkTitle 域名覆盖 ----------
    js = open(JS_DATA, encoding="utf-8").read()
    static_sites = set()
    mblock = re.search(r"const STATIC_LINK_SITES = \{(.*?)\};", js, re.S)
    if mblock:
        static_sites = set(re.findall(r"'([^']+)'\s*:\s*'[^']+'", mblock.group(1)))
    else:
        fail("car-finance-data.js 缺少 STATIC_LINK_SITES 定义")
    domains = set(static_sites)
    for b in active_brands:
        for d in b.get("domains") or []:
            if isinstance(d, str) and d:
                domains.add(d)
    for s in (meta.get("source_sites") or []) if isinstance(meta, dict) else []:
        if isinstance(s, dict):
            for d in s.get("domains") or []:
                if isinstance(d, str) and d:
                    domains.add(d)
    urls = set()
    for _, _, _, r in resolved_models:
        for k in ("spec_url", "finance_url", "charger_source", "cltc_source", "repair_economy_source", "cncap_source", "cias_source"):
            if r.get(k):
                urls.add(r[k])
        for s in r.get("schemes") or []:
            if isinstance(s, dict) and s.get("source"):
                urls.add(s["source"])
    def host_match(url, d):
        try:
            host = (urlparse(url).hostname or "").lower()
        except ValueError:
            return False
        d = d.lower().strip(".")
        return bool(host) and (host == d or host.endswith("." + d))

    def data_domain_covered(url):
        return any(host_match(url, d) for d in domains)

    uncovered = sorted({u for u in urls if not data_domain_covered(u)})
    if uncovered:
        fail("linkTitle() 未覆盖以下 URL 域名（hostname 精确 / 子域后缀匹配失败，会回退显示英文 hostname）: " + ", ".join(uncovered))
    else:
        ok(f"linkTitle() 域名覆盖数据中全部 {len(urls)} 个 URL")

    # ---------- 提示信息 ----------
    pt = Counter(m.get("powertrain") for m in ms)
    media = [f"{m['id']}/{s['id']}" for m, s in schemes if s.get("verify_status") == "media"]
    if media:
        info(f"media 方案 {len(media)} 条：{', '.join(media)}")
        for m in ms:
            sch = m.get("schemes") or []
            if sch and isinstance(sch[0], dict) and sch[0].get("verify_status") != "official":
                warn(f"{m['id']}: 默认方案 schemes[0] 是 {sch[0].get('verify_status')}（{sch[0].get('id')}），建议官方主推方案排第一")
    cltc_null = sum(1 for m in ms if m.get("cltc_kwh_100km") is None)
    no_scheme = [m.get("id") for m in ms if not m.get("schemes")]
    ok(f"规模：{len(ms)} 车型 / {len(schemes)} 方案 / {len(active_brands)} 品牌 / {sum(len([f for f in os.listdir(os.path.join(CATALOG, b)) if f.endswith('.yaml')]) for b in active_ids if os.path.isdir(os.path.join(CATALOG, b)))} 车系；powertrain={dict(pt)}；cltc 为空 {cltc_null} 款")
    if no_scheme:
        info(f"无官方方案车型 {len(no_scheme)} 款（schemes 为空，已填 finance_note，可由页面手动方案对比）：{', '.join(no_scheme[:20])}{'…' if len(no_scheme) > 20 else ''}")

    # 厂商销量（页面厂商排序依据）：品牌销量合计 = 各车系 sales 之和（车系级，同车系只计一次）；无销量品牌排在有销量品牌之后
    seen_series = set()
    brand_sales = {}
    for m in ms:
        skey = (m.get("brand"), m.get("series"))
        if skey in seen_series:
            continue
        seen_series.add(skey)
        brand_sales[skey[0]] = brand_sales.get(skey[0], 0) + (m.get("sales") or 0)
    no_sales_brands = [b.get("name") for b in active_brands if not brand_sales.get(b.get("name"))]
    if no_sales_brands:
        warn("厂商按销量排序缺数据：品牌 " + "、".join(no_sales_brands) + " 没有任何车系 sales，页面厂商排序会把它们排到有销量品牌之后；刷新时补车系级 sales（同月同源）")

    # ---------- 覆盖率（按品牌 expected_configs，仅提示不计 WARN） ----------
    cov = []
    for b in active_brands:
        cnt = collected.get(b["id"], 0)
        exp = b.get("expected_configs")
        if is_int(exp) and exp > 0:
            approx = b.get("expected_configs_basis") == "approx"
            exp_txt = f"约 {exp}" if approx else str(exp)
            gap = exp - cnt
            gap_txt = f"约 {gap}" if approx else str(gap)
            cov.append(f"{b['name']} {cnt}/{exp_txt}" + (f"（缺 {gap_txt}）" if gap > 0 else "（齐）"))
        else:
            cov.append(f"{b['name']} {cnt}/未盘点")
    info("覆盖率：" + "；".join(cov))
    return finish([r for _, _, _, r in resolved_models])


def finish(_models):
    print("PASS %d" % len(PASS))
    for x in PASS:
        print("  ok:", x)
    if INFO:
        for x in INFO:
            print("  info:", x)
    print("WARN %d" % len(WARN))
    for x in WARN:
        print("  warn:", x)
    print("FAIL %d" % len(FAIL))
    for x in FAIL:
        print("  FAIL:", x)
    if FAIL:
        print("\n结果：有 FAIL，禁止发布；修复后重跑。")
        return 1
    if WARN:
        print("\n结果：无 FAIL，有 WARN；WARN 需写入变更摘要交 Maxwell 决定。")
        return 0
    print("\n结果：全部通过。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
