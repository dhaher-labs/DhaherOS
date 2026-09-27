#!/usr/bin/env python3
import json, re, html, sys

def extract(path):
    d = json.load(open(path))
    data = d.get('data', {})
    desc = data.get('description', '')
    h = data.get('html', '')
    t = re.sub(r'<script[\s\S]*?</script>', ' ', h)
    t = re.sub(r'<style[\s\S]*?</style>', ' ', t)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t)
    t = re.sub(r'\s+', ' ', t)
    return desc, t

if __name__ == '__main__':
    desc, t = extract(sys.argv[1])
    start = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    end = int(sys.argv[3]) if len(sys.argv) > 3 else 4000
    print("DESC:", desc)
    print("TEXT:", t[start:end])
