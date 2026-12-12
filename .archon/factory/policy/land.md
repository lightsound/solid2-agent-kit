# マージ方針（solid2-agent-kit）

工場の点検が承認し、CI も通った変更は、次のすべてを満たすときに聞かずにマージしてよい。
1つでも満たさない、または確かめられないときは聞く。

- CI：最新のコミットで CI がすべて成功していて（必須のチェックは `drift`・`check`）、そのコミットが工場の点検で承認されたものと同じ。
- マージできる：main と衝突しない。
- 大きさ：1人で全体を読める大きさで、扱う関心事は1つ。目安は、ロックファイルを除いて変更 500 行以下・30 ファイル以下（工場が測る行数とファイル数で判断する）。
- 触ってはいけない場所（どれか1つでも変えたら聞く。旧工場の gate-policy.json の保護パスと、push を拒否していた AI 向け設定。名前は大文字・小文字を区別しない）：
  - CI とリポの設定（`.github/`）
  - 工場や Archon の設定（`.archon/`、`.factory/`）、Git フック（`.husky/`）
  - AI 向けの指示と設定（どの階層でも）：`AGENTS.md`、`AGENT.md`、`CLAUDE.md`、`GEMINI.md`、`.claude/`、`.agents/`、`.cursor/`、`.gemini/`、`.codex/`、`.devin/`、`.cognition/`、`.windsurf/`、`.zed/`、`.mcp.json`、`opencode.json`、`opencode.jsonc`。旧工場はこれらを変えた変更を push すらしなかったので、ここを変える変更は必ず聞き、要約の先頭でそう言う
  - 依存とロックファイル（どの階層でも）：`package.json`、`bun.lock`、`bun.lockb`、`package-lock.json`、`yarn.lock`、`*-lock.yaml`
  - ビルドやツールの設定（どの階層でも）：`tsconfig*.json`、`vite.config.*`。ルートの `.fallowrc*`、`.importlint*`
  - ルートの `scripts/`、`src/auth/`、`src/billing/`。どの階層でも `migrations/`
  - セキュリティ検査の設定（`.deepsec/`）
- 変更の中身（どれか1つでもあれば聞く。旧工場の機械チェックが保留や push 拒否にしていたもの）：
  - バイナリファイル、シンボリックリンク、サブモジュールの追加・変更
  - テストファイルの削除や改名
  - テストを弱める書き方（`.skip`・`.only`・`.todo`）、型チェックを黙らせる書き方（`@ts-ignore`・`@ts-nocheck`）、lint を黙らせる書き方（`eslint-disable`・`oxlint-disable`）を足す
  - 秘密情報（トークン・鍵・パスワード）や工場の内部の印（`*.ts.net` のホスト名、`[factory-intake:`）が入っている。これは聞くだけでなく、要約の先頭で伝える
- 元に戻せる：マージを取り消せば元どおりになる。
- 未解決が無い：工場の点検に、未回答の質問、意見の割れた指摘、確かめていない受け入れ条件が残っていない。

## マージの前

main に変更を合わせた状態で、そのルートで次の1行を流し、通ったときだけマージする。
2つの変更がそれぞれ CI を通っていても、合わせると壊れることがあるため。

`/opt/shipry-archon-ops/scripts/factory-land-check.ts -- npm test`

`/opt/shipry-archon-ops/scripts/factory-land-check.ts` は工場の VM に固定で置かれた検査の起動口で、合わせた木の外にあるが、この1行は書いたとおりそのまま使う（起動口を外したり、中のコマンドだけを抜き出したりしない）。起動口は工場の共有ホームを汚さないよう、使い捨てのホームでコマンドを動かす（運用リポ lightsound/shipry-archon-ops の `docs/factory-land-check.md`）。

## ホストの決まり（追いついていること）

このリポの main のルールは、PR が main に追いついていること（GitHub の「マージ前にブランチを最新にする」、strict）を求める。
マージを決める前に PR が main から何コミット遅れているかを読み（`archon forge pr.merge-state`）、1コミットでも遅れていれば、
衝突が無く CI が緑でもマージを試みず、`behind` で終える（land の指示にある「ホストが最新であることを求めていて、遅れている」にあたる）。
遅れたまま `merge` を選ぶと、GitHub がマージを断る（HTTP 405）。

## マージの仕方

squash でマージする。

## マージの後

main への push で、成功すべきチェックは `drift`・`check` の2つ（どちらも docs-drift ワークフローの job）。
publish ワークフローは `package.json` を変えた push でだけ走り、その版が npm に無ければ公開する。版を変える変更は `package.json` を触るので必ず聞く。そのときは、前回公開した版からの差分（利用者に配る `files/` と `bin/` の変更）を質問に載せる。前回の公開から後の変更は、版上げを承認した時点でまとめて npm に出るため。
マージの前のチェックは `npm test` だけで、公式ドキュメントとの突き合わせ（drift）はマージの前には流していない（ネットワークから文書を取ってくるため）。`drift` は週ごとの定期実行でも main に付くので、公式ドキュメント側の変化で main が赤くなることがある。
main のチェックが揺らぎで赤くなっても、工場は修理の変更しかマージしなくなる。揺らぎと分かったら報告し、チェックを流し直すかは運用者が決める。
失敗が変更のせいなら、その変更を直す作業を新しく起こす（取り消しは運用者が言ったときだけ）。
