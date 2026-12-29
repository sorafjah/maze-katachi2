# maze-katachi2

「カタチ迷路２」：絵の形をした迷路。外枠だけでなく、中の線も形に沿って流れます。

- 形は12種類、難しさは3段階（やさしい・ふつう・むずかしい）。迷路は毎回新しく作られ、必ず解けます
- 丸を指でなぞって旗まで動かします（パソコンは矢印キーでも可）
- 指2本で拡大・縮小と移動ができます（パソコンはホイール）
- 「印刷」で、同じ形・難しさの迷路をA4の白黒で印刷できます（答えのページも付けられます）
- `index.html` を開くだけで動きます。外部サービスは使いません

## ファイル
| ファイル | 中身 |
|---|---|
| `index.html` `style.css` `app.js` | 画面と操作 |
| `engine.js` | 迷路の道を決める部分 |
| `data.js` | 形ごとの部屋と壁（`tools/build.py` が作る。手で直さない） |
| `tools/shapes.py` | 形の定義。形を足すときはここに書き、`app.js` の `SHAPES` に名前と色を足す |
| `tools/test.js` `tools/play_test.py` | 全部の形×難しさで解けるかの確認 |

作り直し： `pip install shapely numpy` → `python3 tools/build.py` → `node tools/test.js`

文字は BIZ UDPGothic（SIL OFL 1.1、`fonts/OFL.txt`）を必要な字だけにして同梱しています。
