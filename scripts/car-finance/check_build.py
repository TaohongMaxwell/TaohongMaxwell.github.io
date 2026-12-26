# -*- coding: utf-8 -*-
"""校验 Hugo 构建产物中的 car-finance 前后端分离结果（CI 构建后运行）。

用法（站点根目录）：python scripts/car-finance/check_build.py [public_dir]

检查项：
1. vibecoding/car-finance/index.json 存在且可解析（schema_version=2，brands / catalog / policies 非空）；
2. vibecoding/car-finance/index.html 不再内联 scheme-data，且带 data-api 指向 index.json、带 llms.txt 超链接；
3. vibecoding/car-finance/llms.txt 存在且非空（板块专用 AI / Agent 使用说明）。
退出码非 0 表示失败（阻断部署）。
"""
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUB = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "public")
BASE = os.path.join(PUB, "vibecoding", "car-finance")
API_PATH = os.path.join(BASE, "index.json")
HTML_PATH = os.path.join(BASE, "index.html")

errs = []
data = None
if not os.path.isfile(API_PATH):
    errs.append("缺少 vibecoding/car-finance/index.json（页面 outputs 或 car-finance.json 模板未生效）")
else:
    try:
        with open(API_PATH, encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:  # noqa: BLE001
        errs.append(f"index.json 不是合法 JSON: {e}")
    if isinstance(data, dict):
        if data.get("schema_version") != 2:
            errs.append(f"index.json schema_version 应为 2，实际 {data.get('schema_version')!r}")
        for k in ("brands", "catalog", "policies"):
            if not data.get(k):
                errs.append(f"index.json 缺少或为空的字段: {k}")
    elif data is not None:
        errs.append("index.json 顶层必须是对象")

if not os.path.isfile(HTML_PATH):
    errs.append("缺少 vibecoding/car-finance/index.html")
else:
    with open(HTML_PATH, encoding="utf-8") as f:
        html = f.read()
    if "scheme-data" in html:
        errs.append("index.html 仍含内联 scheme-data（前后端分离未生效）")
    if not re.search(r'data-api=["\']?[^"\'\s>]*index\.json', html):
        errs.append("index.html 缺少 data-api 指向 index.json")
    if not re.search(r'href=["\']?[^"\'\s>]*llms\.txt', html):
        errs.append("index.html 缺少 llms.txt 超链接")

LLMS_PATH = os.path.join(BASE, "llms.txt")
if not os.path.isfile(LLMS_PATH) or os.path.getsize(LLMS_PATH) == 0:
    errs.append("缺少 vibecoding/car-finance/llms.txt（板块专用 AI 使用说明）")
else:
    with open(LLMS_PATH, encoding="utf-8") as f:
        llms = f.read()
    for needle in ("index.json", "reproduce_url", "提示词模板"):
        if needle not in llms:
            errs.append(f"llms.txt 缺少关键字：{needle}")

if errs:
    for e in errs:
        print("FAIL:", e)
    sys.exit(1)
print(f"OK: car-finance API {len(data['brands'])} brands / {len(data['policies'])} policies；index.html 无内联数据；llms.txt 可用")
