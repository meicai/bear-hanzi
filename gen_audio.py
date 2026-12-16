# -*- coding: utf-8 -*-
"""Generate pinyin pronunciation mp3s via Baidu public TTS (single-char homophones)."""
import os, time, urllib.request, urllib.parse

OUT = os.path.join(os.path.dirname(__file__), 'web', 'audio')
os.makedirs(OUT, exist_ok=True)

INITIALS = ['b','p','m','f','d','t','n','l','g','k','h','j','q','x','zh','ch','sh','r','z','c','s','y','w']
FINALS = ['a','o','e','i','u','ü','ai','ei','ui','ao','ou','iu','ie','üe','er','an','en','in','un','ün','ang','eng','ing','ong']
WHOLE = ['zhi','chi','shi','ri','zi','ci','si','yi','wu','yu','ye','yue','yuan','yin','yun','ying']

# 教学读音同音字（声母读呼读音，韵母/整体认读按本音）
CHAR = {
 'b':'玻','p':'坡','m':'摸','f':'佛','d':'得','t':'特','n':'讷','l':'勒',
 'g':'哥','k':'科','h':'喝','j':'基','q':'欺','x':'希','zh':'知','ch':'吃','sh':'诗','r':'日',
 'z':'资','c':'雌','s':'思','y':'衣','w':'屋',
 'a':'啊','o':'喔','e':'鹅','i':'衣','u':'乌','ü':'迂','ai':'哀','ei':'诶','ui':'威',
 'ao':'熬','ou':'欧','iu':'优','ie':'耶','üe':'约','er':'儿','an':'安','en':'恩','in':'因',
 'un':'温','ün':'晕','ang':'昂','eng':'鞥','ing':'英','ong':'翁',
 'zhi':'知','chi':'吃','shi':'诗','ri':'日','zi':'资','ci':'雌','si':'思','yi':'衣',
 'wu':'屋','yu':'鱼','ye':'耶','yue':'月','yuan':'渊','yin':'音','yun':'云','ying':'英',
}

def tts(text):
    u = 'https://tts.baidu.com/text2audio?' + urllib.parse.urlencode({
        'tex': text, 'lan': 'zh', 'ctp': '1', 'cuid': 'bear-hanzi',
        'per': '0', 'pdt': '301', 'vol': '9', 'rate': '4'})
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.baidu.com/'})
    r = urllib.request.urlopen(req, timeout=30)
    ct = r.headers.get('Content-Type', '')
    data = r.read()
    if 'audio' not in ct:
        raise RuntimeError('not audio: %s %r' % (ct, data[:100]))
    return data

ok, fail = 0, []
for p in INITIALS + FINALS + WHOLE:
    key = p.replace('ü', 'v')
    path = os.path.join(OUT, key + '.mp3')
    if os.path.exists(path) and os.path.getsize(path) > 500:
        ok += 1; continue
    got = False
    for attempt in range(4):
        try:
            data = tts(CHAR[p])
            with open(path, 'wb') as f:
                f.write(data)
            ok += 1; got = True
            print('OK', p, len(data), flush=True)
            break
        except Exception as ex:
            print('retry', p, attempt, ex, flush=True)
            time.sleep(2 + attempt * 3)
    if not got:
        fail.append(p)
    time.sleep(1.2)
print('done ok=%d fail=%s' % (ok, fail))