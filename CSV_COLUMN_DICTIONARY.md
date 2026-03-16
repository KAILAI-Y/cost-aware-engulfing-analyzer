# CSV 字段来源说明（Data Dictionary）

本文档解释 `outputs/` 目录中主要 CSV 文件每个字段的含义、来源和计算口径。

---

## 1) `grid_results_*.csv`

来源：`scripts/grid_search.py` 调用 `/api/signals` 后逐行写出。  
粒度：**一行 = 一个参数组合（含一个 cost_bps）** 的统计结果。

| 字段               | 来源         | 含义 / 计算方式                          |
| ------------------ | ------------ | ---------------------------------------- |
| `code`             | 请求参数     | 合约代码，如 `MGCJ6`                     |
| `type`             | 请求参数     | 周期类型，如 `m1`                        |
| `time`             | 请求参数     | 回测截止时间                             |
| `horizon`          | 请求参数     | 持仓窗口（K线根数）                      |
| `body_ratio`       | 请求参数     | 吞没实体比例阈值                         |
| `lookback`         | 请求参数     | 回看窗口                                 |
| `volume_window`    | 请求参数     | 成交量均值窗口                           |
| `boundary_buffer`  | 请求参数     | 开/收盘边界过滤分钟                      |
| `take_profit`      | 请求参数     | 止盈点数                                 |
| `atr_enabled`      | 请求参数     | ATR 过滤开关（0/1）                      |
| `atr_period`       | 请求参数     | ATR 周期                                 |
| `atr_multiplier`   | 请求参数     | ATR 倍数阈值                             |
| `cost_bps`         | 请求参数     | 成本（bps）                              |
| `count`            | API `stats`  | 信号样本数                               |
| `winRate`          | API `stats`  | 毛口径胜率                               |
| `avgPnL_short`     | 脚本计算     | `-avgPnL`（做空方向口径）                |
| `avgGain_short`    | 脚本计算     | `-avgGain`（做空方向口径）               |
| `avgLoss_short`    | 脚本计算     | `-avgLoss`（做空方向口径）               |
| `netAvgPnL_short`  | 脚本计算     | `-netAvgPnL`（成本后做空口径）           |
| `netAvgGain_short` | 脚本计算     | `-netAvgGain`（成本后做空口径）          |
| `netAvgLoss_short` | 脚本计算     | `-netAvgLoss`（成本后做空口径）          |
| `netWinRate`       | API `stats`  | 成本后胜率                               |
| `winCount`         | API `stats`  | 毛口径盈利笔数                           |
| `lossCount`        | API `stats`  | 毛口径亏损笔数                           |
| `netWinCount`      | API `stats`  | 成本后盈利笔数（若缺失回退 `winCount`）  |
| `netLossCount`     | API `stats`  | 成本后亏损笔数（若缺失回退 `lossCount`） |
| `score`            | 脚本计算     | `netAvgPnL_short * 100`，用于排序        |
| `error`            | 脚本异常捕获 | 请求失败时写错误信息；正常为空           |

---

## 2) `grid_top_*.csv`

来源：`scripts/grid_search.py` 从 `grid_results_*.csv` 内存结果筛选后写出。  
字段：与 `grid_results_*.csv` 完全一致。  
差异：只保留满足筛选条件并按 `score` 排序的 Top N。

默认筛选条件：

- `count >= min_count`
- `netWinRate >= min_winrate`
- `netAvgPnL_short > 0`

---

## 3) `break_even_summary.csv`

来源：`notebooks/da_train_valid_workflow.ipynb`（Step 6/7）。  
粒度：**一行 = 一个参数组合（不含 cost_bps 维度）** 的 break-even 估计。

| 字段                   | 来源              | 含义 / 计算方式                                              |
| ---------------------- | ----------------- | ------------------------------------------------------------ |
| `break_even_cost_bps`  | Notebook 拟合     | 线性拟合 `netAvgPnL_short = a*cost + b` 后，令 0 求解 `-b/a` |
| `mean_netAvgPnL_short` | Notebook 分组统计 | 该参数组合在不同成本点的平均净收益（做空口径）               |
| `mean_netWinRate`      | Notebook 分组统计 | 该参数组合在不同成本点的平均净胜率                           |
| `mean_count`           | Notebook 分组统计 | 该参数组合样本数均值                                         |
| `horizon`              | 参数键            | 同上                                                         |
| `body_ratio`           | 参数键            | 同上                                                         |
| `lookback`             | 参数键            | 同上                                                         |
| `volume_window`        | 参数键            | 同上                                                         |
| `boundary_buffer`      | 参数键            | 同上                                                         |
| `take_profit`          | 参数键            | 同上                                                         |
| `atr_enabled`          | 参数键            | 同上                                                         |
| `atr_period`           | 参数键            | 同上                                                         |
| `atr_multiplier`       | 参数键            | 同上                                                         |

说明：Notebook 中会先做稳定样本筛选（如 `count>=50` 且 `netWinRate>=0.55`），再计算 break-even。

---

## 4) `break_even_top20.csv`

来源：Notebook 对 `break_even_summary.csv` 的前 20 条截取。  
字段：与 `break_even_summary.csv` 一致。  
用途：报告展示与快速审阅。

---

## 5) `conclusion_break_even.txt`

这不是 CSV，而是 Notebook 自动导出的结论摘要文本，便于直接贴到 README / 汇报文档。

---

- 本项目统一展示“做空方向”收益：
  - 正值 = 对做空有利
  - 负值 = 对做空不利
- `avg*` 为毛口径，`netAvg*` 为成本后口径。
- 简历和报告优先使用 `net*` 字段做结论。
