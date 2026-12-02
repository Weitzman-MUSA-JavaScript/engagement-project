# -*- coding: utf-8 -*-
"""
Polacca Wash 风环境快速诊断脚本（场地范围版）v2
======================================================
v2 改动：
  1. 运行结束自动导出网页地图用的 CSV（与 3dm 同一文件夹；文件未保存时会让你选文件夹）：
       wind.csv          A 盛行风·大风日风速（网页"避风"条件用这一个）
       wind_day.csv      B 日间风；wind_night.csv C 夜间风；wind_stable.csv D 稳定层结
       elevation.csv     场地内地形高程（与风场同一网格）
     每行一个网格点：x, y, z, 数值（m/s）, 风的来向（度）。坐标为模型坐标。
  2. 细网格背风遮蔽 Sx 先对地形做轻度平滑（sx_smooth_m，默认 6 m），
     避免扫描地形里的灌木、草丛造成椒盐状的"假遮蔽"；房屋、台地等较大的遮挡仍然保留。
  3. 每个风况的结果 mesh 上以用户文本（WindAnalysis）记录参数，方便核对。
  4. 没有场地边界也能运行：场地边界默认 All（整块地形）；选 Curve 但不选任何曲线、
     直接回车，也会自动改用整块地形，不会中断。
兼容：Rhino 7 / Rhino 8，旧编辑器 EditPythonScript (IronPython 2.7)
      和新编辑器 ScriptEditor (Python 3) 都能运行；不需要 numpy。

用途：选取地形 mesh（或曲面），再选场地范围，在场地内生成风速色块、风向箭头、
流线、图例，并标出疑似"风口"。四种风况各放一个图层：

  A  盛行西南风 · 大风日（中性层结）
       二维气柱质量守恒诊断模型 div(h·u)=0 → 台地顶加速、谷道导流；
       再用 Winstral Sx 背风遮蔽指数折减台地背风侧风速。
  B  日间上谷/上坡风 · 晴稳日：热力坡风 + 谷风 + 弱背景风。
  C  夜间下泄/排水风 · 晴稳夜：重力流 u = sqrt(g'·h·sinα / Cd)，
       冷空气层厚度随汇水面积增加；另生成"冷空气堆积潜势"图层。
  D  西南风 + 稳定层结（可选）：顶盖压低，台地变成"岛"，气流绕行、
       沿谷道汇集，狭口加速 —— 通道效应最明显。

【环境范围 + 场地边界】
  运行时依次选两个范围（命令行选项）：
    1) 环境范围（大网格，计算环境风）
         Auto       场地外扩缓冲（默认 ≥1500 m）
         Curve      选闭合曲线（可多选）
         Rectangle  在视图里拉一个矩形
         All        整块地形
    2) 场地边界（细网格，出图）
         Curve / Rectangle：同上
         All        不单独划场地，只在环境范围内用单层网格计算（原脚本做法）
  环境大网格算质量守恒风场、背风遮蔽、谷轴、TPI、大流域汇水 —— 台地绕流、
  谷道导流这些需要周边地形的部分；场地细网格（默认场地长边 200 格）在此基础上
  重算背风遮蔽 Sx、局地坡度/坡向、细汇水，远处上风地形自动取环境网格高程。
  图层：每个风况图层画场地细网格结果，其子图层 Env 画环境大网格结果
  （默认各用各的色标和图例，env_same_scale=True 可统一色标）。

【颜色对比】
  色标只用场地内的数值统计，不再被场地外的极端值压缩。color_mode：
    "quantile"  分位数分级（默认）：每一档颜色占场地面积相同，差异最明显；
                但色差不等于等量风速差，要看图例数值。
    "stretch"   线性拉伸：场地内 P2–P98 映射到整条色带。
    "fixed"     固定色标（原脚本做法：A/D 风速比 0.6–1.4，其余 0–最大值）。
  color_bands > 1 时用分档色块（面片单色，边界清晰）；= 0 为平滑渐变。

说明：诊断/示意级模型（类似 WindNinja 质量守恒 + 经验热力坡风），
用于判断空间格局；不能替代 CFD/WRF，绝对数值需用实测数据校准。

使用：打开本文件 → 运行 → 选地形（文档单位建议为米，Z 为真实高程）
      → 选环境范围 → 选场地边界 → 勾选风况 → 输入盛行风来向、参考风速。
      结果在图层 Polacca_Wind::* 下，切换子图层对比。
"""
from __future__ import print_function, division

import bisect
import math
import time

try:
    import Rhino
    import Rhino.Geometry as rg
    import rhinoscriptsyntax as rs
    import scriptcontext as sc
    import System
    from System.Drawing import Color
    IN_RHINO = True
except ImportError:          # 允许在 Rhino 外测试计算部分
    IN_RHINO = False


# ----------------------------------------------------------------------------
# 参数（单位：米、m/s、度）
# ----------------------------------------------------------------------------
CFG = dict(
    # 网格
    grid_target=140,             # 整块地形模式：长边方向网格数
    cell_size_m=None,            # 强制细网格尺寸(m)，None = 自动
    max_cells=40000,             # 整块地形模式：网格总数上限
    auto_resample=True,          # 整块地形模式：地形只占包围盒一小部分时自动加密网格

    # 场地模式：两级网格
    site_grid_target=200,        # 细网格：场地长边方向网格数（400 m 场地 ≈ 2 m 一格）
    max_cells_fine=60000,        # 细网格总数上限（越大越细也越慢）
    fine_buffer_min_m=60.0,      # 细网格在场地外多算一圈的最小宽度
    fine_buffer_frac=0.15,       # 细网格缓冲 = max(最小值, 该比例 × 场地长边)
    max_cells_coarse=30000,      # 环境大网格总数上限
    sigma_local_fine_m=20.0,     # 细网格坡风/汇水使用的平滑尺度（滤掉树、房屋的毛刺）
    sx_smooth_m=6.0,             # 细网格背风遮蔽 Sx 前的地形平滑尺度(m)；0 = 不平滑

    # 场地范围
    site_buffer_m=None,          # 环境范围选 Auto 时的外扩缓冲(m)，None = 自动
    site_buffer_min_m=1500.0,    # 自动缓冲的最小值（上风遮挡/谷道需要周边地形）
    site_buffer_frac=0.5,        # 自动缓冲 = max(最小值, 该比例 × 场地长边)
    site_curve_div=1000,         # 非折线边界曲线的离散点数
    draw_env=True,               # 每个风况下用子图层 Env 画出环境大网格的风场
    env_same_scale=False,        # True = 环境与场地用同一色标（场地内数值决定）；False = 各自色标、各自图例
    env_arrow_count=30,          # 环境范围长边方向大约多少个箭头

    # 盛行风
    prevailing_from_deg=225.0,   # 来向，北=0 顺时针；225 = 西南风
    u_ref=10.0,                  # A：开阔地 10 m 高度参考风速（春季大风日）
    u_stable=6.0,                # D：稳定层结时的环境风速
    neutral_lid_factor=2.0,      # A：顶盖 = 最高点 + 该系数 × 地形起伏
    stable_depth_frac=0.45,      # D：顶盖 = 低处高程(P10) + 该系数 × 起伏
    aloft_factor=1.2,            # D：伸出冷层的台地顶风速 = 环境风 × 该系数
    block_frac=0.1,              # 气柱厚度 < 该比例 × 典型厚度 时视为障碍
    max_speedup=2.5,             # 加速倍数上限（防止数值尖峰）
    shelter_dmax_m=1200.0,       # Sx 背风遮蔽搜索距离
    shelter_full_deg=20.0,       # Sx 达到该角度时遮蔽最强
    shelter_max_reduction=0.6,   # 最大折减比例

    # 地形分析
    sigma_local_m=80.0,          # 坡风使用的平滑尺度
    sigma_valley_m=600.0,        # 谷轴（谷风）使用的平滑尺度
    tpi_radius_m=1500.0,         # 地形位置指数 TPI 平滑尺度
    tpi_norm_frac=0.15,          # TPI 归一化（× 起伏）
    min_slope=0.002,

    # 夜间下泄风
    night_dT=4.0, night_T=285.0, night_Cd=0.015,
    night_h0=10.0, night_k=0.004, night_hmax=80.0, night_vmax=6.0,
    u_bg_night=3.0,              # 逆温层以上背景风（只作用在台地顶）
    pool_slope=0.02,             # 低于此坡度的谷底视为易积冷

    # 日间上谷/上坡风
    day_dT=1.5, day_T=300.0, day_Cd=0.03,
    day_h0=50.0, day_k=0.01, day_hmax=400.0, day_vmax=5.0,
    u_bg_day=2.5,                # 晴稳日弱背景风

    # 求解器
    sor_max_iter=3000, sor_tol=1e-3,

    # 风口识别
    gap_ratio_thr=1.15, gap_radius_m=1500.0, gap_max_n=8,

    # 显示 / 颜色
    color_mode="quantile",       # "quantile" 分位数 | "stretch" 线性拉伸 | "fixed" 固定色标
    color_bands=10,              # >1 = 分档色块（边界清晰）；0 = 平滑渐变
    clip_lo_p=2.0, clip_hi_p=98.0,   # stretch 模式的拉伸范围（场地内百分位）
    ratio_view=True,             # A/D 显示风速比（局地风速 / 参考风速）
    ratio_range=(0.6, 1.4),      # fixed 模式下的风速比色标范围
    common_scale=False,          # True = 所有风况同一色标（quantile 模式无效）
    draw_arrows=True, draw_streamlines=True,
    arrow_count=28,              # 场地长边方向大约多少个箭头
    arrow_color=(20, 20, 20),
    export_csv=True,             # True = 导出网页地图用的 CSV（见文件开头说明）
    default_scenarios="ABC",
)

SCEN = {
    "A": dict(layer="A_Prevailing_SW_Windy", label="A 盛行西南风·大风日（中性）"),
    "B": dict(layer="B_Day_Upvalley", label="B 日间上谷/上坡风·晴稳日"),
    "C": dict(layer="C_Night_Drainage", label="C 夜间下泄风·晴稳夜"),
    "D": dict(layer="D_SW_Stable_Channeling", label="D 西南风+稳定层结（通道效应）"),
}
ROOT_LAYER = "Polacca_Wind"

# 高对比色带（类 Turbo：深蓝→青→绿→黄→橙→深红，两端不过暗，黑色箭头仍可见）
CONTRAST_RAMP = [(0.00, (55, 45, 150)), (0.10, (60, 90, 215)), (0.20, (55, 145, 245)),
                 (0.31, (30, 195, 225)), (0.42, (40, 230, 160)), (0.52, (115, 250, 95)),
                 (0.62, (185, 240, 55)), (0.72, (240, 205, 50)), (0.82, (250, 145, 40)),
                 (0.91, (225, 75, 20)), (1.00, (165, 15, 15))]
SPEED_RAMP = [(0.00, (38, 70, 160)), (0.25, (40, 150, 200)), (0.50, (120, 200, 120)),
              (0.70, (250, 220, 80)), (0.85, (245, 140, 50)), (1.00, (200, 30, 40))]
RATIO_RAMP = [(0.0, (33, 102, 172)), (0.25, (103, 169, 207)), (0.5, (247, 247, 247)),
              (0.75, (239, 138, 98)), (1.0, (178, 24, 43))]
POOL_RAMP = [(0.0, (245, 245, 245)), (0.5, (120, 170, 220)), (1.0, (20, 50, 140))]

MODE_DESC = {
    "quantile": "颜色=场地内分位数分级（每档面积相同；色差≠等量风速差，以图例数值为准）",
    "stretch": "颜色=场地内 P%g–P%g 线性拉伸",
    "fixed": "颜色=固定色标",
}


# ============================================================================
# 数值部分（纯 Python；网格为一维列表，索引 k = j*nx + i，i 向东，j 向北）
# ============================================================================
def clamp(v, a, b):
    return a if v < a else (b if v > b else v)


def percentile_sorted(s, p):
    if not s:
        return 0.0
    x = p / 100.0 * (len(s) - 1)
    i = int(x)
    if i >= len(s) - 1:
        return s[-1]
    return s[i] + (s[i + 1] - s[i]) * (x - i)


def percentile(vals, p):
    return percentile_sorted(sorted(vals), p)


def fill_missing(Z, nx, ny):
    """None → 邻域平均逐步填补。"""
    Z = list(Z)
    good = [z for z in Z if z is not None]
    mean = sum(good) / len(good)
    miss = [k for k in range(nx * ny) if Z[k] is None]
    for _ in range(400):
        miss = [k for k in miss if Z[k] is None]
        if not miss:
            break
        upd = []
        for k in miss:
            j, i = divmod(k, nx)
            s, c = 0.0, 0
            for jj, ii in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
                if 0 <= jj < ny and 0 <= ii < nx:
                    z = Z[jj * nx + ii]
                    if z is not None:
                        s += z
                        c += 1
            if c:
                upd.append((k, s / c))
        if not upd:
            break
        for k, v in upd:
            Z[k] = v
    return [mean if z is None else z for z in Z]


def _box_rows(A, nx, ny, r):
    out = [0.0] * (nx * ny)
    w = 2 * r + 1
    for j in range(ny):
        b = j * nx
        row = A[b:b + nx]
        ext = [row[0]] * r + row + [row[-1]] * r
        s = sum(ext[:w])
        out[b] = s / w
        for i in range(1, nx):
            s += ext[i + w - 1] - ext[i - 1]
            out[b + i] = s / w
    return out


def _box_cols(A, nx, ny, r):
    out = [0.0] * (nx * ny)
    w = 2 * r + 1
    for i in range(nx):
        col = A[i::nx]
        ext = [col[0]] * r + col + [col[-1]] * r
        s = sum(ext[:w])
        out[i] = s / w
        for j in range(1, ny):
            s += ext[j + w - 1] - ext[j - 1]
            out[j * nx + i] = s / w
    return out


def gblur(A, nx, ny, sigma):
    """三次盒式滤波近似高斯平滑，sigma 以网格数计。"""
    if sigma < 0.5:
        return list(A)
    r = max(1, int(round((math.sqrt(4 * sigma * sigma + 1) - 1) / 2)))
    B = list(A)
    for _ in range(3):
        B = _box_rows(B, nx, ny, r)
    for _ in range(3):
        B = _box_cols(B, nx, ny, r)
    return B


def gradient(A, nx, ny, d):
    gx = [0.0] * (nx * ny)
    gy = [0.0] * (nx * ny)
    for j in range(ny):
        for i in range(nx):
            k = j * nx + i
            if 0 < i < nx - 1:
                gx[k] = (A[k + 1] - A[k - 1]) / (2 * d)
            elif i == 0:
                gx[k] = (A[k + 1] - A[k]) / d
            else:
                gx[k] = (A[k] - A[k - 1]) / d
            if 0 < j < ny - 1:
                gy[k] = (A[k + nx] - A[k - nx]) / (2 * d)
            elif j == 0:
                gy[k] = (A[k + nx] - A[k]) / d
            else:
                gy[k] = (A[k] - A[k - nx]) / d
    return gx, gy


def bil(A, nx, ny, fi, fj):
    fi = clamp(fi, 0.0, nx - 1.0001)
    fj = clamp(fj, 0.0, ny - 1.0001)
    i0, j0 = int(fi), int(fj)
    tx, ty = fi - i0, fj - j0
    k = j0 * nx + i0
    return ((A[k] * (1 - tx) + A[k + 1] * tx) * (1 - ty)
            + (A[k + nx] * (1 - tx) + A[k + nx + 1] * tx) * ty)


def wind_toward(from_deg):
    """气象来向 → 气流去向单位向量 (x=东, y=北)。"""
    t = math.radians(from_deg)
    return -math.sin(t), -math.cos(t)


def shelter_sx(Z, nx, ny, d, from_deg, dmax):
    """Winstral Sx：沿上风方向的最大仰角（度）。>0 表示被上风地形遮挡。"""
    t = math.radians(from_deg)
    ux, uy = math.sin(t), math.cos(t)          # 指向上风
    steps = max(1, int(dmax / d))
    sx = [0.0] * (nx * ny)
    for j in range(ny):
        for i in range(nx):
            z = Z[j * nx + i]
            best = -90.0
            for s in range(1, steps + 1):
                zu = bil(Z, nx, ny, i + ux * s, j + uy * s)
                a = math.degrees(math.atan((zu - z) / (s * d)))
                if a > best:
                    best = a
            sx[j * nx + i] = best
    return sx


def mass_consistent(Z, nx0, ny0, d, ex, ey, lid, hmin_frac, max_iter, tol):
    """
    二维气柱质量守恒调整：min ∫h|u-u0|²  s.t. div(h·u)=0
    → u = u0 + ∇φ，  div(h∇φ) = -div(h·u0)，边界 φ=0（开放边界）。
    外围加缓冲区（地形渐变到低处平地）以避免边界虚假加速。
    返回单位来流下的 ux, uy, blocked（均为原网格大小）以及迭代次数。
    """
    p = max(8, max(nx0, ny0) // 8)
    nx, ny = nx0 + 2 * p, ny0 + 2 * p
    n = nx * ny
    base = percentile(Z, 5)
    Zp = [0.0] * n
    for j in range(ny):
        jj = min(max(j - p, 0), ny0 - 1)
        dj = max(p - j, j - (ny0 + p - 1), 0)
        for i in range(nx):
            ii = min(max(i - p, 0), nx0 - 1)
            di = max(p - i, i - (nx0 + p - 1), 0)
            dist = min(max(di, dj), p) / float(p)
            w = 0.5 * (1 + math.cos(math.pi * dist))
            Zp[j * nx + i] = base + (Z[jj * nx0 + ii] - base) * w

    h = [lid - z for z in Zp]
    href = max(percentile(h, 95), 1.0)
    hmin = hmin_frac * href
    blocked = [hh <= hmin for hh in h]
    h = [max(hh, hmin) / href for hh in h]

    hE = [0.0] * n
    hN = [0.0] * n
    for j in range(ny):
        for i in range(nx):
            k = j * nx + i
            if i < nx - 1:
                a, b = h[k], h[k + 1]
                hE[k] = 2 * a * b / (a + b)
            if j < ny - 1:
                a, b = h[k], h[k + nx]
                hN[k] = 2 * a * b / (a + b)

    groups = ([], [])
    for j in range(1, ny - 1):
        for i in range(1, nx - 1):
            k = j * nx + i
            ce, cw, cn, cs = hE[k], hE[k - 1], hN[k], hN[k - nx]
            bb = d * ((ce - cw) * ex + (cn - cs) * ey)
            groups[(i + j) % 2].append((k, ce, cw, cn, cs, 1.0 / (ce + cw + cn + cs), bb,
                                        blocked[k]))

    om = 2.0 / (1.0 + math.sin(math.pi / max(nx, ny)))
    phi = [0.0] * n
    it = 0
    for it in range(max_iter):
        check = (it % 25 == 0)
        maxd = 0.0
        for grp in groups:
            if check:
                for k, ce, cw, cn, cs, iS, bb, blk in grp:
                    dl = (ce * phi[k + 1] + cw * phi[k - 1] + cn * phi[k + nx]
                          + cs * phi[k - nx] + bb) * iS - phi[k]
                    phi[k] += om * dl
                    if not blk and abs(dl) > maxd:
                        maxd = abs(dl)
            else:
                for k, ce, cw, cn, cs, iS, bb, blk in grp:
                    phi[k] += om * ((ce * phi[k + 1] + cw * phi[k - 1] + cn * phi[k + nx]
                                     + cs * phi[k - nx] + bb) * iS - phi[k])
        if check and it > 50 and maxd / d < tol:
            break

    ux = [0.0] * (nx0 * ny0)
    uy = [0.0] * (nx0 * ny0)
    blk = [False] * (nx0 * ny0)
    for j0 in range(ny0):
        j = j0 + p
        for i0 in range(nx0):
            i = i0 + p
            k = j * nx + i
            ue_e = ex + (phi[k + 1] - phi[k]) / d
            ue_w = ex + (phi[k] - phi[k - 1]) / d
            vn_n = ey + (phi[k + nx] - phi[k]) / d
            vn_s = ey + (phi[k] - phi[k - nx]) / d
            o = j0 * nx0 + i0
            ux[o] = 0.5 * (ue_e + ue_w)
            uy[o] = 0.5 * (vn_n + vn_s)
            blk[o] = blocked[k]
    return ux, uy, blk, it + 1


def flow_accumulation(Zs, nx, ny, d):
    """D8 汇水面积 (m²)。"""
    n = nx * ny
    acc = [d * d] * n
    nbrs = [(-1, -1, 1.4142), (-1, 0, 1.0), (-1, 1, 1.4142), (0, -1, 1.0),
            (0, 1, 1.0), (1, -1, 1.4142), (1, 0, 1.0), (1, 1, 1.4142)]
    for idx in sorted(range(n), key=lambda k: -Zs[k]):
        j, i = divmod(idx, nx)
        z = Zs[idx]
        best, bi = 0.0, -1
        for dj, di, w in nbrs:
            jj, ii = j + dj, i + di
            if 0 <= jj < ny and 0 <= ii < nx:
                k = jj * nx + ii
                s = (z - Zs[k]) / w
                if s > best:
                    best, bi = s, k
        if bi >= 0:
            acc[bi] += acc[idx]
    return acc


def terrain_geometry(Z, nx, ny, d, relief, cfg, pre=None):
    """pre：来自粗网格、已重采样到本网格的大尺度场（Zv、Zt、acc）。"""
    n = nx * ny
    if pre is not None:
        Zl = gblur(Z, nx, ny, cfg["sigma_local_fine_m"] / d)
        Zv, Zt = pre["Zv"], pre["Zt"]
        Zr = Zl                  # TPI 用平滑地表，避免树木/房屋被当成山脊
    else:
        Zl = gblur(Z, nx, ny, cfg["sigma_local_m"] / d)
        Zv = gblur(Z, nx, ny, cfg["sigma_valley_m"] / d)
        Zt = gblur(Z, nx, ny, cfg["tpi_radius_m"] / d)
        Zr = Z
    gxl, gyl = gradient(Zl, nx, ny, d)
    gxv, gyv = gradient(Zv, nx, ny, d)
    s = cfg["tpi_norm_frac"] * relief
    G = dict(dx=[0.0] * n, dy=[0.0] * n, slope=[0.0] * n, valley=[0.0] * n,
             ridge=[0.0] * n)
    for k in range(n):
        tpi = Zr[k] - Zt[k]
        v = clamp(-tpi / s, 0.0, 1.0)
        r = clamp(tpi / s, 0.0, 1.0)
        sl = math.hypot(gxl[k], gyl[k]) + 1e-9
        sv = math.hypot(gxv[k], gyv[k]) + 1e-9
        # 下坡方向：坡面用局部坡度（坡风），谷底用平滑谷轴（谷风）
        bx = (1 - v) * (-gxl[k] / sl) + v * (-gxv[k] / sv)
        by = (1 - v) * (-gyl[k] / sl) + v * (-gyv[k] / sv)
        bm = math.hypot(bx, by) + 1e-9
        G["dx"][k], G["dy"][k] = bx / bm, by / bm
        G["slope"][k] = max((1 - v) * sl + v * sv, cfg["min_slope"])
        G["valley"][k], G["ridge"][k] = v, r
    if pre is not None:
        # 细汇水（场地内小沟）与粗汇水（上游大流域）取大值
        accf = flow_accumulation(Zl, nx, ny, d)
        G["acc"] = [a if a > b else b for a, b in zip(accf, pre["acc"])]
    else:
        G["acc"] = flow_accumulation(Zv, nx, ny, d)
    G["Zv"], G["Zt"] = Zv, Zt
    return G


def resample_to(A, src, dst):
    """把网格场 A 从 src 网格双线性插值到 dst 网格。网格 = (x0, y0, cell, nx, ny)，文档单位。"""
    x0s, y0s, cs, nxs, nys = src
    x0d, y0d, cd, nxd, nyd = dst
    out = []
    for j in range(nyd):
        fj = (y0d + j * cd - y0s) / cs
        for i in range(nxd):
            out.append(bil(A, nxs, nys, (x0d + i * cd - x0s) / cs, fj))
    return out


def shelter_sx_nested(Zf, nx, ny, df, Zc, nxc, nyc, dc, oi, oj, ratio, from_deg, dmax):
    """
    细网格上的 Winstral Sx。上风采样距离先按细网格步长，之后按 8% 递增；
    采样点落在细网格内用细高程，落在外面用粗网格高程。
    oi, oj, ratio：细网格 (i, j) 对应粗网格坐标 (oi + i·ratio, oj + j·ratio)。
    """
    t = math.radians(from_deg)
    ux, uy = math.sin(t), math.cos(t)          # 指向上风
    offs = []
    s = df
    while s <= dmax:
        offs.append((s, ux * s / df, uy * s / df, ux * s / dc, uy * s / dc))
        s += max(df, 0.08 * s)
    xmax, ymax = nx - 1.0, ny - 1.0
    sx = [0.0] * (nx * ny)
    for j in range(ny):
        cj = oj + j * ratio
        for i in range(nx):
            k = j * nx + i
            z = Zf[k]
            ci = oi + i * ratio
            best = -1e9
            for s, fi, fj, gi, gj in offs:
                a, b = i + fi, j + fj
                if 0.0 <= a <= xmax and 0.0 <= b <= ymax:
                    zu = bil(Zf, nx, ny, a, b)
                else:
                    zu = bil(Zc, nxc, nyc, ci + gi, cj + gj)
                g = (zu - z) / s
                if g > best:
                    best = g
            sx[k] = math.degrees(math.atan(best))
    return sx


def thermal_wind(G, cfg, mode):
    p = "night_" if mode == "night" else "day_"
    gp = 9.81 * cfg[p + "dT"] / cfg[p + "T"]
    sign = 1.0 if mode == "night" else -1.0          # 夜间下坡，日间上坡
    ux, uy = [], []
    for k in range(len(G["acc"])):
        h = clamp(cfg[p + "h0"] + cfg[p + "k"] * math.sqrt(G["acc"][k]),
                  cfg[p + "h0"], cfg[p + "hmax"])
        spd = min(math.sqrt(gp * h * G["slope"][k] / cfg[p + "Cd"]), cfg[p + "vmax"])
        ux.append(sign * G["dx"][k] * spd)
        uy.append(sign * G["dy"][k] * spd)
    return ux, uy


def compute_fields(Z, valid, nx, ny, d, cfg, scenarios, log=None, ctx=None, export=None):
    """
    Z: 高程(m) 列表（已填补）；d: 网格尺寸(m)。返回 {key: dict(ux, uy, spd, ref, ...)}。
    ctx   ：场地细网格模式下，从环境大网格重采样来的大尺度场以及细网格 Sx。
    export：传入 dict 时，把大尺度场（谷轴、TPI、汇水、未加遮蔽的质量守恒风场）
            写进去，供场地细网格使用。
    """
    log = log or print
    if ctx is None:
        zv = [Z[k] for k in range(nx * ny) if valid[k]]
        relief = max(percentile(zv, 98) - percentile(zv, 2), 1.0)
    else:
        relief = ctx["relief"]
    log("地形起伏(P2-P98) ≈ %.0f m，网格 %.1f m，%d×%d" % (relief, d, nx, ny))
    t0 = time.time()
    G = terrain_geometry(Z, nx, ny, d, relief, cfg, pre=ctx)
    log("地形分析完成 %.1fs" % (time.time() - t0))
    if export is not None:
        export.update(relief=relief, Zv=G["Zv"], Zt=G["Zt"], acc=G["acc"])
    ex, ey = wind_toward(cfg["prevailing_from_deg"])
    n = nx * ny
    out = {}

    if any(k in scenarios for k in "ABC"):
        t0 = time.time()
        if ctx is None:
            lid = max(Z) + cfg["neutral_lid_factor"] * relief
            nux, nuy, _, it = mass_consistent(Z, nx, ny, d, ex, ey, lid, cfg["block_frac"],
                                              cfg["sor_max_iter"], cfg["sor_tol"])
            if export is not None:
                export.update(nux=list(nux), nuy=list(nuy))
            sx = shelter_sx(Z, nx, ny, d, cfg["prevailing_from_deg"], cfg["shelter_dmax_m"])
            log("中性求解 %d 次迭代 %.1fs" % (it, time.time() - t0))
        else:
            nux, nuy, sx = list(ctx["nux"]), list(ctx["nuy"]), ctx["sx"]
        for k in range(n):
            f = 1 - cfg["shelter_max_reduction"] * clamp(sx[k] / cfg["shelter_full_deg"], 0, 1)
            nux[k] *= f
            nuy[k] *= f

    if "A" in scenarios:
        U = cfg["u_ref"]
        out["A"] = dict(ux=[v * U for v in nux], uy=[v * U for v in nuy], ref=U,
                        note="中性层结；来向 %.0f°，参考风速 %.1f m/s；含背风遮蔽 Sx"
                             % (cfg["prevailing_from_deg"], U))
    if "B" in scenarios:
        tx, ty = thermal_wind(G, cfg, "day")
        Ub = cfg["u_bg_day"]
        out["B"] = dict(ux=[tx[k] + nux[k] * Ub for k in range(n)],
                        uy=[ty[k] + nuy[k] * Ub for k in range(n)], ref=Ub,
                        note="热力上坡/上谷风 + %.1f m/s 背景风（ΔT=%.1fK）"
                             % (Ub, cfg["day_dT"]))
    if "C" in scenarios:
        tx, ty = thermal_wind(G, cfg, "night")
        Ub = cfg["u_bg_night"]
        rd = G["ridge"]
        pool = [G["valley"][k] * clamp(1 - G["slope"][k] / cfg["pool_slope"], 0, 1)
                for k in range(n)]
        out["C"] = dict(ux=[tx[k] + rd[k] * nux[k] * Ub for k in range(n)],
                        uy=[ty[k] + rd[k] * nuy[k] * Ub for k in range(n)],
                        ref=Ub, pool=pool,
                        note="重力下泄流 u=√(g'h·sinα/Cd)，ΔT=%.1fK；台地顶叠加 %.1f m/s 逆温层上方风"
                             % (cfg["night_dT"], Ub))
    if "D" in scenarios:
        t0 = time.time()
        if ctx is None:
            lid = percentile(zv, 10) + cfg["stable_depth_frac"] * relief
            ux, uy, blocked, it = mass_consistent(Z, nx, ny, d, ex, ey, lid, cfg["block_frac"],
                                                  cfg["sor_max_iter"], cfg["sor_tol"])
            if export is not None:
                export.update(dux=list(ux), duy=list(uy), lid_s=lid,
                              dblk=[1.0 if b else 0.0 for b in blocked])
        else:
            lid, ux, uy, it = ctx["lid_s"], ctx["dux"], ctx["duy"], 0
            blocked = [b >= 0.5 for b in ctx["dblk"]]
        U = cfg["u_stable"]
        a = U * cfg["aloft_factor"]
        ux = [ex * a if blocked[k] else ux[k] * U for k in range(n)]
        uy = [ey * a if blocked[k] else uy[k] * U for k in range(n)]
        out["D"] = dict(ux=ux, uy=uy, ref=U, blocked=blocked,
                        note="稳定层结：冷层顶 ≈ %.0f m，高于冷层的台地视为绕流障碍；环境风 %.1f m/s"
                             % (lid, U))
        if ctx is None:
            log("稳定求解 %d 次迭代 %.1fs" % (it, time.time() - t0))

    for key, r in out.items():
        cap = cfg["max_speedup"] * max(r["ref"], cfg["night_vmax"] if key in "BC" else 0)
        spd = []
        for k in range(n):
            s = math.hypot(r["ux"][k], r["uy"][k])
            if s > cap:
                f = cap / s
                r["ux"][k] *= f
                r["uy"][k] *= f
                s = cap
            spd.append(s)
        r["spd"] = spd
        r["valley"] = G["valley"]
    return out


def find_gaps(r, valid, nx, ny, d, thr, radius_m, maxn):
    blocked = r.get("blocked")
    m = 3
    cand = []
    for j in range(m, ny - m):
        for i in range(m, nx - m):
            k = j * nx + i
            if not valid[k] or r["valley"][k] <= 0.2:
                continue
            if blocked is not None and blocked[k]:
                continue
            ratio = r["spd"][k] / r["ref"]
            if ratio > thr:
                cand.append((ratio, j, i))
    cand.sort(reverse=True)
    r2 = (radius_m / d) ** 2
    picked = []
    for ratio, j, i in cand:
        if all((j - pj) ** 2 + (i - pi) ** 2 > r2 for pj, pi, _ in picked):
            picked.append((j, i, ratio))
            if len(picked) >= maxn:
                break
    return picked


def trace_streamlines(ux, uy, valid, nx, ny, seed_step, vmin=0.2, max_steps=600):
    occ_res = max(2, seed_step // 2)
    onx = nx // occ_res + 1
    occ = [-1] * (onx * (ny // occ_res + 1))

    def vel(fi, fj):
        if fi < 0 or fj < 0 or fi >= nx - 1 or fj >= ny - 1:
            return None
        if not valid[int(round(fj)) * nx + int(round(fi))]:
            return None
        return bil(ux, nx, ny, fi, fj), bil(uy, nx, ny, fi, fj)

    def trace(fi, fj, sgn, lid):
        pts = [(fi, fj)]
        step = 0.5
        for _ in range(max_steps):
            v = vel(fi, fj)
            if v is None:
                break
            sp = math.hypot(v[0], v[1])
            if sp < vmin:
                break
            v2 = vel(fi + sgn * 0.5 * step * v[0] / sp, fj + sgn * 0.5 * step * v[1] / sp)
            if v2 is None:
                break
            sp2 = math.hypot(v2[0], v2[1])
            if sp2 < vmin:
                break
            fi += sgn * step * v2[0] / sp2
            fj += sgn * step * v2[1] / sp2
            if fi < 0 or fj < 0 or fi >= nx - 1 or fj >= ny - 1:
                break
            o = (int(fj) // occ_res) * onx + int(fi) // occ_res
            if occ[o] not in (-1, lid):
                break
            occ[o] = lid
            pts.append((fi, fj))
        return pts

    lines = []
    h = seed_step // 2
    for sj in range(h, ny - 1, seed_step):
        for si in range(h, nx - 1, seed_step):
            if not valid[sj * nx + si] or occ[(sj // occ_res) * onx + si // occ_res] != -1:
                continue
            lid = sj * nx + si
            f = trace(float(si), float(sj), 1, lid)
            bk = trace(float(si), float(sj), -1, lid)
            pts = list(reversed(bk)) + f[1:]
            if len(pts) >= 8:
                lines.append(pts)
    return lines


def polygon_mask(poly, x0, y0, cell, nx, ny):
    """扫描线判断网格点是否在多边形内。poly = [(x, y), ...]（首尾不必重复）。"""
    m = [False] * (nx * ny)
    n = len(poly)
    edges = [(poly[q], poly[(q + 1) % n]) for q in range(n)]
    for j in range(ny):
        y = y0 + j * cell
        xs = []
        for (ax, ay), (bx, by) in edges:
            if (ay <= y < by) or (by <= y < ay):
                xs.append(ax + (y - ay) * (bx - ax) / (by - ay))
        if len(xs) < 2:
            continue
        xs.sort()
        for a, b in zip(xs[0::2], xs[1::2]):
            i0 = max(0, int(math.ceil((a - x0) / cell)))
            i1 = min(nx - 1, int(math.floor((b - x0) / cell)))
            base = j * nx
            for i in range(i0, i1 + 1):
                m[base + i] = True
    return m


def nice_ceil(v):
    if v <= 0:
        return 1.0
    e = 10 ** math.floor(math.log10(v))
    for m in (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10):
        if m * e >= v:
            return m * e
    return 10 * e


def ramp_rgb(t, ramp):
    t = clamp(t, 0.0, 1.0)
    for (t0, c0), (t1, c1) in zip(ramp[:-1], ramp[1:]):
        if t <= t1:
            f = (t - t0) / (t1 - t0) if t1 > t0 else 0
            return tuple(int(round(c0[q] + (c1[q] - c0[q]) * f)) for q in range(3))
    return ramp[-1][1]


class ColorScale(object):
    """
    把数值映射到色带位置 t∈[0,1]。
      quantile：t = 该值在场地内的排名（分位数），每段颜色面积相同 → 对比最大
      stretch ：t = (v - P_lo) / (P_hi - P_lo)
      fixed   ：t = (v - vmin) / (vmax - vmin)
    bands > 1 时把 t 量化为若干档，各档颜色在整条色带上均匀分布。
    """

    def __init__(self, vals, ramp, mode="quantile", bands=0, lo_p=2.0, hi_p=98.0, fixed=None):
        self.ramp = ramp
        self.mode = mode
        self.bands = int(bands or 0)
        self.s = sorted(vals)
        if fixed is not None and mode != "quantile":
            self.vmin, self.vmax = float(fixed[0]), float(fixed[1])
        else:
            self.vmin = percentile_sorted(self.s, lo_p)
            self.vmax = percentile_sorted(self.s, hi_p)
        if self.vmax - self.vmin < 1e-9:
            self.vmax = self.vmin + 1e-6

    def t(self, v):
        if self.mode == "quantile":
            n = len(self.s)
            if n < 2:
                return 0.5
            r = 0.5 * (bisect.bisect_left(self.s, v) + bisect.bisect_right(self.s, v)) - 0.5
            return clamp(r / (n - 1.0), 0.0, 1.0)
        return clamp((v - self.vmin) / (self.vmax - self.vmin), 0.0, 1.0)

    def pos(self, v):
        t = self.t(v)
        if self.bands > 1:
            b = min(int(t * self.bands), self.bands - 1)
            return b / (self.bands - 1.0)
        return t

    def rgb(self, v):
        return ramp_rgb(self.pos(v), self.ramp)

    def value_at(self, t):
        """图例刻度：色带位置 t 对应的数值。"""
        if self.mode == "quantile":
            return percentile_sorted(self.s, 100.0 * t)
        return self.vmin + t * (self.vmax - self.vmin)


# ============================================================================
# Rhino 部分
# ============================================================================
def to_mesh(oid):
    geo = rs.coercegeometry(oid)
    if isinstance(geo, rg.Mesh):
        return geo
    brep = rs.coercebrep(oid)
    parts = rg.Mesh.CreateFromBrep(brep, rg.MeshingParameters.QualityRenderMesh)
    m = rg.Mesh()
    for p in parts:
        m.Append(p)
    return m


def sample_terrain(mesh, cell, bb):
    x0, y0 = bb.Min.X + cell * 0.5, bb.Min.Y + cell * 0.5
    nx = max(3, int((bb.Max.X - bb.Min.X) / cell))
    ny = max(3, int((bb.Max.Y - bb.Min.Y) / cell))
    ztop = bb.Max.Z + 10 * cell
    pts = [rg.Point3d(x0 + i * cell, y0 + j * cell, ztop) for j in range(ny) for i in range(nx)]
    Z = [None] * (nx * ny)
    ok = False
    try:
        from System.Collections.Generic import List
        ml = List[rg.Mesh]()
        ml.Add(mesh)
        pl = List[rg.Point3d]()
        for p in pts:
            pl.Add(p)
        hits, idx = rg.Intersect.Intersection.ProjectPointsToMeshesEx(
            ml, pl, rg.Vector3d(0, 0, -1), sc.doc.ModelAbsoluteTolerance)
        for p, k in zip(hits, idx):
            k = int(k)
            if Z[k] is None or p.Z > Z[k]:
                Z[k] = p.Z
        ok = any(z is not None for z in Z)
    except Exception as e:
        print("批量投影失败，改用逐点射线：%s" % e)
    if not ok:
        down = rg.Vector3d(0, 0, -1)
        for k, p in enumerate(pts):
            t = rg.Intersect.Intersection.MeshRay(mesh, rg.Ray3d(p, down))
            if t >= 0:
                Z[k] = ztop - t
    return x0, y0, nx, ny, Z


def ensure_layer(name, parent=None):
    full = parent + "::" + name if parent else name
    if not rs.IsLayer(full):
        rs.AddLayer(name, parent=parent)
    ids = rs.ObjectsByLayer(full)
    if ids:
        rs.DeleteObjects(ids)
    return full


def attr_for(layer_full, color=None):
    a = Rhino.DocObjects.ObjectAttributes()
    a.LayerIndex = sc.doc.Layers.FindByFullPath(layer_full, -1)
    if color is not None:
        a.ColorSource = Rhino.DocObjects.ObjectColorSource.ColorFromObject
        a.ObjectColor = Color.FromArgb(*color)
    return a


def add_grid_mesh(Gd, mask, layer, z_off, vert_rgb=None, face_rgb=None):
    """
    在 mask 范围内生成贴地网格。
      vert_rgb(k)  → 共享顶点、平滑渐变
      face_rgb(ks) → 每个面独立顶点、单色（分档时边界清晰）
    """
    nx, ny, Zd, cell = Gd["nx"], Gd["ny"], Gd["Zd"], Gd["cell"]
    x0, y0 = Gd["x0"], Gd["y0"]
    mesh = rg.Mesh()
    if face_rgb is not None:
        for j in range(ny - 1):
            for i in range(nx - 1):
                k = j * nx + i
                ks = (k, k + 1, k + nx + 1, k + nx)
                if not (mask[ks[0]] and mask[ks[1]] and mask[ks[2]] and mask[ks[3]]):
                    continue
                col = Color.FromArgb(*face_rgb(ks))
                vids = []
                for q in ks:
                    jj, ii = divmod(q, nx)
                    vids.append(mesh.Vertices.Add(x0 + ii * cell, y0 + jj * cell, Zd[q] + z_off))
                    mesh.VertexColors.Add(col)
                mesh.Faces.AddFace(vids[0], vids[1], vids[2], vids[3])
    else:
        vid = [-1] * (nx * ny)
        for j in range(ny):
            y = y0 + j * cell
            for i in range(nx):
                k = j * nx + i
                if mask[k]:
                    vid[k] = mesh.Vertices.Add(x0 + i * cell, y, Zd[k] + z_off)
                    mesh.VertexColors.Add(Color.FromArgb(*vert_rgb(k)))
        for j in range(ny - 1):
            for i in range(nx - 1):
                k = j * nx + i
                a, b, c, e = vid[k], vid[k + 1], vid[k + nx + 1], vid[k + nx]
                if a >= 0 and b >= 0 and c >= 0 and e >= 0:
                    mesh.Faces.AddFace(a, b, c, e)
    if mesh.Faces.Count == 0:
        return
    mesh.Normals.ComputeNormals()
    sc.doc.Objects.AddMesh(mesh, attr_for(layer))


def draw_field(Gd, vals, mask, cs, layer, z_off):
    if cs.bands > 1:
        add_grid_mesh(Gd, mask, layer, z_off,
                      face_rgb=lambda ks: cs.rgb(0.25 * (vals[ks[0]] + vals[ks[1]]
                                                         + vals[ks[2]] + vals[ks[3]])))
    else:
        add_grid_mesh(Gd, mask, layer, z_off, vert_rgb=lambda k: cs.rgb(vals[k]))


def add_arrows(Gd, r, valid, vmax, step, layer, z_off, color):
    """所有箭头合并为一个带顶点色的平面 mesh。"""
    nx, ny, Zd, cell = Gd["nx"], Gd["ny"], Gd["Zd"], Gd["cell"]
    Lmax = 0.9 * step * cell
    mesh = rg.Mesh()
    col = Color.FromArgb(*color)

    def V(x, y, z):
        q = mesh.Vertices.Add(x, y, z)
        mesh.VertexColors.Add(col)
        return q

    for j in range(step // 2, ny, step):
        for i in range(step // 2, nx, step):
            k = j * nx + i
            s = r["spd"][k]
            if not valid[k] or s < 0.03 * vmax:
                continue
            L = Lmax * min(s / vmax, 1.0)
            dx, dy = r["ux"][k] / s, r["uy"][k] / s
            px, py = -dy, dx
            cx, cy = Gd["x0"] + i * cell, Gd["y0"] + j * cell
            z = Zd[k] + z_off
            hl = max(0.35 * L, 0.125 * Lmax)
            hw, sw = 0.2 * Lmax, 0.05 * Lmax
            tx, ty = cx - dx * L / 2, cy - dy * L / 2
            hx, hy = cx + dx * L / 2, cy + dy * L / 2
            bx, by = hx - dx * hl, hy - dy * hl
            a = V(tx + px * sw, ty + py * sw, z)
            b = V(bx + px * sw, by + py * sw, z)
            c = V(bx - px * sw, by - py * sw, z)
            e = V(tx - px * sw, ty - py * sw, z)
            mesh.Faces.AddFace(a, b, c, e)
            f = V(bx + px * hw, by + py * hw, z)
            g = V(hx, hy, z)
            h = V(bx - px * hw, by - py * hw, z)
            mesh.Faces.AddFace(f, g, h)
    if mesh.Faces.Count:
        mesh.Normals.ComputeNormals()
        sc.doc.Objects.AddMesh(mesh, attr_for(layer))


def add_streamlines(Gd, r, valid, seed_step, layer, z_off):
    nx, ny = Gd["nx"], Gd["ny"]
    lines = trace_streamlines(r["ux"], r["uy"], valid, nx, ny, seed_step)
    a = attr_for(layer, (30, 30, 30))
    for pts in lines:
        pl = rg.Polyline([rg.Point3d(Gd["x0"] + fi * Gd["cell"], Gd["y0"] + fj * Gd["cell"],
                                     bil(Gd["Zd"], nx, ny, fi, fj) + z_off) for fi, fj in pts])
        sc.doc.Objects.AddPolyline(pl, a)
    return len(lines)


def add_boundary(Gd, polys, layer, z_off):
    """把场地边界贴到地形上画出来。"""
    nx, ny, cell = Gd["nx"], Gd["ny"], Gd["cell"]
    a = attr_for(layer, (0, 0, 0))
    for pl in polys:
        pts = []
        ring = list(pl) + [pl[0]]
        for (ax, ay), (bx, by) in zip(ring[:-1], ring[1:]):
            m = max(1, int(math.hypot(bx - ax, by - ay) / cell))
            for s in range(m):
                t = s / float(m)
                x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                z = bil(Gd["Zd"], nx, ny, (x - Gd["x0"]) / cell, (y - Gd["y0"]) / cell) + z_off
                pts.append(rg.Point3d(x, y, z))
        if len(pts) >= 2:
            pts.append(pts[0])
            sc.doc.Objects.AddPolyline(rg.Polyline(pts), a)


def add_text(txt, pt, height, layer):
    """添加文字，并按实际包围盒缩放到指定高度（避免注释比例导致文字过大）。"""
    tid = rs.AddText(txt, pt, height)
    if not tid:
        return
    bbx = rs.BoundingBox(tid)
    if bbx:
        hgt = bbx[3].Y - bbx[0].Y
        if hgt > 1e-9:
            f = height / hgt
            rs.ScaleObject(tid, pt, [f, f, f])
    rs.ObjectLayer(tid, layer)


def add_legend(Gd, layer, title, note, cs, fmt, slot=0):
    W, H = Gd["W"], Gd["H"]
    L = max(W, H)
    x = Gd["bbmax_x"] + 0.06 * L + slot * 0.35 * L
    y = Gd["bbmin_y"] + 0.1 * H
    z = Gd["bbmax_z"]
    bw, bh = 0.03 * L, max(0.6 * H, 0.35 * L)
    th = 0.018 * L
    mesh = rg.Mesh()

    def quad(ya, yb, ca, cb):
        a = mesh.Vertices.Add(x, ya, z)
        mesh.VertexColors.Add(ca)
        b = mesh.Vertices.Add(x + bw, ya, z)
        mesh.VertexColors.Add(ca)
        c = mesh.Vertices.Add(x + bw, yb, z)
        mesh.VertexColors.Add(cb)
        e = mesh.Vertices.Add(x, yb, z)
        mesh.VertexColors.Add(cb)
        mesh.Faces.AddFace(a, b, c, e)

    if cs.bands > 1:
        nb = cs.bands
        for b in range(nb):
            col = Color.FromArgb(*ramp_rgb(b / (nb - 1.0), cs.ramp))
            quad(y + bh * b / nb, y + bh * (b + 1) / nb, col, col)
        ticks = [b / float(nb) for b in range(nb + 1)] if nb <= 12 else [q / 5.0 for q in range(6)]
    else:
        n = 40
        for q in range(n):
            t0, t1 = q / float(n), (q + 1) / float(n)
            quad(y + t0 * bh, y + t1 * bh, Color.FromArgb(*ramp_rgb(t0, cs.ramp)),
                 Color.FromArgb(*ramp_rgb(t1, cs.ramp)))
        ticks = [q / 5.0 for q in range(6)]
    mesh.Normals.ComputeNormals()
    sc.doc.Objects.AddMesh(mesh, attr_for(layer))
    for t in ticks:
        add_text(fmt % cs.value_at(t), [x + bw * 1.4, y + t * bh - th * 0.5, z], th, layer)
    add_text(title, [x, y + bh + th * 1.5, z], th * 1.2, layer)
    for q, line in enumerate(note.split("\n")):
        add_text(line, [x, y - th * (2.5 + 1.6 * q), z], th * 0.7, layer)


EXPORT_NAMES = {"A": "wind", "B": "wind_day", "C": "wind_night", "D": "wind_stable"}


def export_folder():
    import os
    if sc.doc.Path:
        return os.path.dirname(sc.doc.Path)
    folder = rs.BrowseForFolder(message="文件还没保存：选择导出 CSV 的文件夹")
    return folder or os.path.expanduser("~")


def export_csv(Gd, results, mask):
    """导出网页地图用的 CSV：每个风况一个文件 + 场地高程。坐标为模型坐标。"""
    import io
    import os
    folder = export_folder()
    nx, ny = Gd["nx"], Gd["ny"]
    cells = [k for k in range(nx * ny) if mask[k]]

    def xyz(k):
        j, i = divmod(k, nx)
        return Gd["x0"] + i * Gd["cell"], Gd["y0"] + j * Gd["cell"], Gd["Zd"][k]

    path = os.path.join(folder, "elevation.csv")
    with io.open(path, "w", encoding="utf-8") as f:
        f.write(u"x,y,z,elevation\n")
        for k in cells:
            x, y, z = xyz(k)
            f.write(u"%.3f,%.3f,%.3f,%.3f\n" % (x, y, z, z))
    print("CSV 已导出：%s（%d 点）" % (path, len(cells)))
    for key, r in results.items():
        name = EXPORT_NAMES.get(key, "wind_" + key)
        path = os.path.join(folder, name + ".csv")
        with io.open(path, "w", encoding="utf-8") as f:
            f.write(u"x,y,z,%s,from_deg\n" % name)
            for k in cells:
                x, y, z = xyz(k)
                fd = math.degrees(math.atan2(-r["ux"][k], -r["uy"][k])) % 360
                f.write(u"%.3f,%.3f,%.3f,%.3f,%.1f\n" % (x, y, z, r["spd"][k], fd))
        print("CSV 已导出：%s" % path)


def pick_region(cfg, prompt, options, default, fallback):
    """命令行选项选范围。返回 None = 取消；"all" / "auto"；或多边形列表 [[(x, y), ...], ...]。
    选 Curve / Rectangle 却没有选到任何东西时，改用 fallback（"all" 或 "auto"）而不是中断。"""
    opt = rs.GetString(prompt, default, options)
    if opt is None:
        return None
    o = opt.strip().lower()
    if o.startswith("al"):
        return "all"
    if o.startswith("au"):
        return "auto"
    if o.startswith("r"):
        print("%s：在视图中拉一个矩形" % prompt.split("（")[0])
        pts = rs.GetRectangle()
        if not pts:
            print("没有拉矩形，改用 %s。" % fallback)
            return fallback
        return [[(p.X, p.Y) for p in pts]]
    ids = rs.GetObjects("%s：选择闭合曲线（可多选；直接回车 = 不选）" % prompt.split("（")[0], rs.filter.curve)
    if not ids:
        print("没有选曲线，改用 %s。" % fallback)
        return fallback
    polys = []
    for cid in ids:
        if not rs.IsCurveClosed(cid):
            print("跳过一条未闭合的曲线。")
            continue
        if rs.IsPolyline(cid):
            pts = rs.PolylineVertices(cid)
        else:
            pts = rs.DivideCurve(cid, cfg["site_curve_div"])
        xy = [(p.X, p.Y) for p in pts]
        if len(xy) > 2 and abs(xy[0][0] - xy[-1][0]) < 1e-9 and abs(xy[0][1] - xy[-1][1]) < 1e-9:
            xy = xy[:-1]
        if len(xy) >= 3:
            polys.append(xy)
    if not polys:
        print("没有可用的闭合曲线，改用 %s。" % fallback)
        return fallback
    return polys


def polys_bbox(polys):
    xs = [p[0] for pl in polys for p in pl]
    ys = [p[1] for pl in polys for p in pl]
    return min(xs), max(xs), min(ys), max(ys)


def union_mask(polys, x0, y0, cell, nx, ny):
    m = [False] * (nx * ny)
    for pl in polys:
        mk = polygon_mask(pl, x0, y0, cell, nx, ny)
        m = [a or b for a, b in zip(m, mk)]
    return m


def main():
    cfg = dict(CFG)
    oid = rs.GetObject("选择地形 mesh / 曲面",
                       rs.filter.mesh | rs.filter.surface | rs.filter.polysurface, preselect=True)
    if not oid:
        return
    env = pick_region(cfg, "环境范围（大网格，计算环境风；Auto=场地外扩缓冲）",
                      ["Auto", "Curve", "Rectangle", "All"], "Auto", "auto")
    if env is None:
        return
    site = pick_region(cfg, "场地边界（细网格，出图；All=整块地形，没有边界就直接回车）",
                       ["All", "Curve", "Rectangle"], "All", "all")
    if site is None:
        return
    items = [(SCEN[k]["label"], k in cfg["default_scenarios"]) for k in "ABCD"]
    res = rs.CheckListBox(items, "选择要计算的风况", "Polacca Wash 风环境")
    if not res:
        return
    scen = "".join(k for k, it in zip("ABCD", res) if it[1])
    if not scen:
        return
    v = rs.GetReal("盛行风来向（度，北=0 顺时针）", cfg["prevailing_from_deg"], 0, 360)
    if v is None:
        return
    cfg["prevailing_from_deg"] = v
    if "A" in scen:
        v = rs.GetReal("大风日参考风速 m/s（开阔地 10 m）", cfg["u_ref"], 0.5, 40)
        if v is None:
            return
        cfg["u_ref"] = v

    scale = Rhino.RhinoMath.UnitScale(sc.doc.ModelUnitSystem, Rhino.UnitSystem.Meters)
    mesh = to_mesh(oid)
    bb = mesh.GetBoundingBox(True)

    def clip_box(a0, a1, b0, b1):
        a0, a1 = max(bb.Min.X, a0), min(bb.Max.X, a1)
        b0, b1 = max(bb.Min.Y, b0), min(bb.Max.Y, b1)
        if a1 - a0 <= 0 or b1 - b0 <= 0:
            return None
        return rg.BoundingBox(rg.Point3d(a0, b0, bb.Min.Z), rg.Point3d(a1, b1, bb.Max.Z))

    def fit_cell(box, c, maxc):
        nc = (box.Max.X - box.Min.X) * (box.Max.Y - box.Min.Y) / (c * c)
        return c * math.sqrt(nc / float(maxc)) if nc > maxc else c

    env_polys = env if isinstance(env, list) else []
    site_polys = site if isinstance(site, list) else []

    # ---- 计算范围与网格尺寸 ----
    coarse = None
    if site_polys:
        sx0, sx1, sy0, sy1 = polys_bbox(site_polys)
        Ls = max(sx1 - sx0, sy1 - sy0)
        # 场地细网格：场地 + 一小圈缓冲
        fbuf = max(cfg["fine_buffer_min_m"] / scale, cfg["fine_buffer_frac"] * Ls)
        dom = clip_box(sx0 - fbuf, sx1 + fbuf, sy0 - fbuf, sy1 + fbuf)
        if dom is None:
            print("场地边界与地形不重叠，请检查。")
            return
        if cfg["cell_size_m"]:
            cell = cfg["cell_size_m"] / scale
        else:
            cell = fit_cell(dom, Ls / cfg["site_grid_target"], cfg["max_cells_fine"])
        # 环境大网格
        if env == "all":
            cdom = bb
        elif env == "auto":
            if cfg["site_buffer_m"] is not None:
                buf = cfg["site_buffer_m"] / scale
            else:
                buf = max(cfg["site_buffer_min_m"] / scale, cfg["site_buffer_frac"] * Ls)
            cdom = clip_box(sx0 - buf, sx1 + buf, sy0 - buf, sy1 + buf)
        else:
            ex0, ex1, ey0, ey1 = polys_bbox(env_polys)
            if ex0 > dom.Min.X or ex1 < dom.Max.X or ey0 > dom.Min.Y or ey1 < dom.Max.Y:
                print("注意：环境范围没有完全包住场地，已自动扩大到包住场地。")
            cdom = clip_box(min(ex0, dom.Min.X), max(ex1, dom.Max.X),
                            min(ey0, dom.Min.Y), max(ey1, dom.Max.Y))
        if cdom is None:
            print("环境范围与地形不重叠，请检查。")
            return
        ccell = fit_cell(cdom, max(2 * cell, Ls / 40.0), cfg["max_cells_coarse"])
        rs.Prompt("采样地形（环境大网格）…")
        cx0, cy0, cnx, cny, cZraw = sample_terrain(mesh, ccell, cdom)
        cvalid = [z is not None for z in cZraw]
        if sum(cvalid) < 100:
            print("环境范围内采样到的地形点太少，请检查。")
            return
        coarse = dict(x0=cx0, y0=cy0, cell=ccell, nx=cnx, ny=cny, valid=cvalid,
                      Zd=fill_missing(cZraw, cnx, cny))
        print("环境大网格：%.0f × %.0f m，%d×%d，%.1f m 一格" % (
            (cdom.Max.X - cdom.Min.X) * scale, (cdom.Max.Y - cdom.Min.Y) * scale,
            cnx, cny, ccell * scale))
        polys = site_polys
    else:
        # 不单独划场地：在环境范围内用单层网格（与原脚本相同）
        if env_polys:
            ex0, ex1, ey0, ey1 = polys_bbox(env_polys)
            dom = clip_box(ex0, ex1, ey0, ey1)
            if dom is None:
                print("环境范围与地形不重叠，请检查。")
                return
        else:
            dom = bb
        sx0, sx1, sy0, sy1 = dom.Min.X, dom.Max.X, dom.Min.Y, dom.Max.Y
        W, H = sx1 - sx0, sy1 - sy0
        cell = cfg["cell_size_m"] / scale if cfg["cell_size_m"] else max(W, H) / cfg["grid_target"]
        polys = env_polys

    rs.Prompt("采样地形…")
    t0 = time.time()
    x0, y0, nx, ny, Zraw = sample_terrain(mesh, cell, dom)
    valid = [z is not None for z in Zraw]
    frac = sum(valid) / float(nx * ny)
    if coarse is None and cfg["auto_resample"] and not cfg["cell_size_m"] and 0 < frac < 0.6:
        f = max(math.sqrt(frac / 0.6), math.sqrt(nx * ny / float(cfg["max_cells"])))
        if f < 0.95:
            print("地形只占包围盒 %.0f%%，网格加密为 %.2f 倍" % (frac * 100, 1 / f))
            cell *= f
            x0, y0, nx, ny, Zraw = sample_terrain(mesh, cell, dom)
            valid = [z is not None for z in Zraw]
    if sum(valid) < 100:
        print("采样到的地形点太少，请检查所选对象。")
        return
    print("采样 %d×%d 点，用时 %.1fs；文档单位→米 系数 %.4g" % (nx, ny, time.time() - t0, scale))

    # ---- 场地掩膜 ----
    n = nx * ny
    if polys:
        inside = union_mask(polys, x0, y0, cell, nx, ny)
        n_in = sum(inside)
        site = [valid[k] and inside[k] for k in range(n)]
        n_site = sum(site)
        if n_in and n_site < 0.9 * n_in:
            print("注意：场地内约 %.0f%% 范围没有地形数据。" % (100.0 * (1 - n_site / float(n_in))))
    else:
        site = list(valid)
        n_site = sum(site)
    if n_site < 30:
        print("场地内只有 %d 个网格点，太少。请把 cell_size_m 设小一些或检查场地边界。" % n_site)
        return
    print("场地内网格点 %d 个，网格尺寸 %.1f m" % (n_site, cell * scale))
    idx = [k for k in range(n) if site[k]]

    Zd = fill_missing(Zraw, nx, ny)
    Zm = [z * scale for z in Zd]
    d = cell * scale

    rs.Prompt("计算风场…（可能需要几十秒）")
    env_results = None
    if coarse is not None:
        cZm = [z * scale for z in coarse["Zd"]]
        dc = coarse["cell"] * scale
        print("—— 环境大网格 ——")
        E = {}
        env_results = compute_fields(cZm, coarse["valid"], coarse["nx"], coarse["ny"], dc,
                                     cfg, scen, export=E)
        src = (coarse["x0"], coarse["y0"], coarse["cell"], coarse["nx"], coarse["ny"])
        dst = (x0, y0, cell, nx, ny)
        ctx = dict(relief=E["relief"])
        for key in ("Zv", "Zt", "acc", "nux", "nuy", "dux", "duy", "dblk"):
            if key in E:
                ctx[key] = resample_to(E[key], src, dst)
        if "lid_s" in E:
            ctx["lid_s"] = E["lid_s"]
        print("—— 场地细网格 ——")
        if any(k in scen for k in "ABC"):
            t1 = time.time()
            Zsx = gblur(Zm, nx, ny, cfg["sx_smooth_m"] / d) if cfg["sx_smooth_m"] > 0 else Zm
            ctx["sx"] = shelter_sx_nested(
                Zsx, nx, ny, d, cZm, coarse["nx"], coarse["ny"], dc,
                (x0 - coarse["x0"]) / coarse["cell"], (y0 - coarse["y0"]) / coarse["cell"],
                cell / coarse["cell"], cfg["prevailing_from_deg"], cfg["shelter_dmax_m"])
            print("细网格背风遮蔽 Sx 用时 %.1fs" % (time.time() - t1))
        results = compute_fields(Zm, valid, nx, ny, d, cfg, scen, ctx=ctx)
    else:
        results = compute_fields(Zm, valid, nx, ny, d, cfg, scen)

    # ---- 显示参数 ----
    sW, sH = sx1 - sx0, sy1 - sy0
    zsite = [Zd[k] for k in idx]
    relief_doc = percentile(zsite, 98) - percentile(zsite, 2)
    z_off = max(0.002 * max(sW, sH), 0.01 * relief_doc)
    site_n_cells = max(sW, sH) / cell
    arrow_step = max(2, int(site_n_cells) // cfg["arrow_count"])
    seed_step = max(3, int(site_n_cells) // 25)
    gap_radius = max(min(cfg["gap_radius_m"], 0.3 * max(sW, sH) * scale), 3 * d)

    Gc = None
    if coarse is not None:
        Gc = dict(x0=coarse["x0"], y0=coarse["y0"], cell=coarse["cell"], Zd=coarse["Zd"],
                  nx=coarse["nx"], ny=coarse["ny"])
        nc = coarse["nx"] * coarse["ny"]
        env_in = (union_mask(env_polys, Gc["x0"], Gc["y0"], Gc["cell"], Gc["nx"], Gc["ny"])
                  if env_polys else [True] * nc)
        site_in_c = union_mask(site_polys, Gc["x0"], Gc["y0"], Gc["cell"], Gc["nx"], Gc["ny"])
        env_mask = [coarse["valid"][k] and env_in[k] and not site_in_c[k] for k in range(nc)]
        eidx = [k for k in range(nc) if env_mask[k]] or [k for k in range(nc) if coarse["valid"][k]]
        env_arrow_step = max(2, max(Gc["nx"], Gc["ny"]) // cfg["env_arrow_count"])
        # 图例放在环境范围右侧
        lx0, lx1, ly0, ly1 = cdom.Min.X, cdom.Max.X, cdom.Min.Y, cdom.Max.Y
        ztop = max(max(zsite), max(coarse["Zd"][k] for k in eidx))
    else:
        lx0, lx1, ly0, ly1 = sx0, sx1, sy0, sy1
        ztop = max(zsite)
    Gd = dict(x0=x0, y0=y0, cell=cell, Zd=Zd, nx=nx, ny=ny, W=lx1 - lx0, H=ly1 - ly0,
              bbmax_x=lx1, bbmin_y=ly0, bbmax_z=ztop + 5 * z_off)

    mode = cfg["color_mode"]
    bands = int(cfg["color_bands"] or 0)
    lo_p, hi_p = cfg["clip_lo_p"], cfg["clip_hi_p"]
    common = None
    if cfg["common_scale"] and mode != "quantile":
        allv = [results[key]["spd"][k] for key in scen for k in idx]
        common = ((percentile(allv, lo_p), percentile(allv, hi_p)) if mode == "stretch"
                  else (0.0, nice_ceil(percentile(allv, 98))))

    def make_scale(vs, use_ratio):
        if mode == "fixed":
            if use_ratio:
                return ColorScale(vs, RATIO_RAMP, "fixed", bands, fixed=cfg["ratio_range"])
            return ColorScale(vs, SPEED_RAMP, "fixed", bands,
                              fixed=common or (0.0, nice_ceil(percentile(vs, 98))))
        if mode == "stretch":
            return ColorScale(vs, CONTRAST_RAMP, "stretch", bands, lo_p, hi_p,
                              fixed=None if use_ratio else common)
        return ColorScale(vs, CONTRAST_RAMP, "quantile", bands)

    def legend_fmt(cs, use_ratio):
        span = cs.value_at(1.0) - cs.value_at(0.0)
        if use_ratio:
            return "×%.3f" if span < 0.15 else "×%.2f"
        return "%.2f m/s" if span < 2.0 else "%.1f m/s"

    def speed_stats(r, ids, label):
        s = sorted(r["spd"][k] for k in ids)
        return "%s风速 P5 %.1f / 中位 %.1f / P95 %.1f / 最大 %.1f m/s" % (
            label, percentile_sorted(s, 5), percentile_sorted(s, 50),
            percentile_sorted(s, 95), s[-1]), max(percentile_sorted(s, 98), 1e-6)

    mode_desc = MODE_DESC.get(mode, "")
    if mode == "stretch":
        mode_desc = mode_desc % (lo_p, hi_p)

    rs.EnableRedraw(False)
    try:
        if not rs.IsLayer(ROOT_LAYER):
            rs.AddLayer(ROOT_LAYER)
        if polys or env_polys:
            bl = ensure_layer("Boundaries", ROOT_LAYER)
            if polys:
                add_boundary(Gd, polys, bl, z_off * 2.0)
            if env_polys and Gc is not None:
                add_boundary(Gc, env_polys, bl, z_off * 2.0)
        first = True
        for key in scen:
            r = results[key]
            layer = ensure_layer(SCEN[key]["layer"], ROOT_LAYER)
            use_ratio = cfg["ratio_view"] and key in "AD"
            leg_title = ("风速比 = 局地风速 / %.1f m/s" % r["ref"]) if use_ratio else "风速 m/s"

            # 场地（细网格）
            vals = [v / r["ref"] for v in r["spd"]] if use_ratio else r["spd"]
            cs = make_scale([vals[k] for k in idx], use_ratio)
            draw_field(Gd, vals, site, cs, layer, z_off)
            stats, vmax_arrow = speed_stats(r, idx, "场地内")
            if cfg["draw_arrows"]:
                add_arrows(Gd, r, site, vmax_arrow, arrow_step, layer, z_off * 1.6,
                           cfg["arrow_color"])
            if cfg["draw_streamlines"]:
                add_streamlines(Gd, r, site, seed_step, layer, z_off * 1.3)
            add_legend(Gd, layer, SCEN[key]["label"] + "（场地）",
                       leg_title + "\n" + mode_desc + "\n" + r["note"] + "\n" + stats,
                       cs, legend_fmt(cs, use_ratio))
            print("%s  %s" % (SCEN[key]["label"], stats))

            # 环境（大网格），放在该风况的子图层 Env
            if env_results is not None and cfg["draw_env"]:
                er = env_results[key]
                el = ensure_layer("Env", layer)
                evals = [v / er["ref"] for v in er["spd"]] if use_ratio else er["spd"]
                ecs = cs if cfg["env_same_scale"] else make_scale([evals[k] for k in eidx], use_ratio)
                draw_field(Gc, evals, env_mask, ecs, el, z_off * 0.5)
                estats, evmax = speed_stats(er, eidx, "环境范围")
                if cfg["draw_arrows"]:
                    add_arrows(Gc, er, env_mask, evmax, env_arrow_step, el, z_off * 1.2,
                               cfg["arrow_color"])
                if not cfg["env_same_scale"]:
                    add_legend(Gd, el, SCEN[key]["label"] + "（环境）",
                               leg_title + "\n" + mode_desc + "\n" + estats,
                               ecs, legend_fmt(ecs, use_ratio), slot=1)
                print("%s  %s" % (SCEN[key]["label"], estats))

            if key in "AD":
                gaps = find_gaps(r, site, nx, ny, d, cfg["gap_ratio_thr"],
                                 gap_radius, cfg["gap_max_n"])
                for j, i, ratio in gaps:
                    tid = rs.AddTextDot("风口 ×%.2f" % ratio,
                                        [x0 + i * cell, y0 + j * cell, Zd[j * nx + i] + z_off * 3])
                    rs.ObjectLayer(tid, layer)
                print("%s：场地内识别到 %d 处谷道加速点（>×%.2f）" % (key, len(gaps), cfg["gap_ratio_thr"]))

            if key == "C":
                pl = ensure_layer("C_Night_ColdPool", ROOT_LAYER)
                pv = [r["pool"][k] for k in idx]
                if mode == "fixed":
                    pcs = ColorScale(pv, POOL_RAMP, "fixed", bands, fixed=(0.0, 1.0))
                else:
                    pcs = ColorScale(pv, POOL_RAMP, "stretch", bands, lo_p, hi_p)
                draw_field(Gd, r["pool"], site, pcs, pl, z_off * 1.1)
                add_legend(Gd, pl, "C 冷空气堆积潜势", "谷底 × 坡度平缓程度（0-1，相对值）",
                           pcs, "%.2f", slot=2)
                rs.LayerVisible(pl, False)

            meta = '{"scenario": "%s", "from_deg": %.1f, "ref_ms": %.2f, "cell_m": %.2f, "sx_smooth_m": %.1f}' % (
                key, cfg["prevailing_from_deg"], r["ref"], d, cfg["sx_smooth_m"])
            for oid in (rs.ObjectsByLayer(layer) or []):
                if rs.IsMesh(oid):
                    rs.SetUserText(oid, "WindAnalysis", meta)
            rs.LayerVisible(layer, first)      # 只显示第一个风况，避免叠色
            first = False
        if cfg["export_csv"]:
            export_csv(Gd, results, site)
    finally:
        rs.EnableRedraw(True)
    print("完成。结果在图层 %s 下；每个风况的 Env 子图层是环境大网格结果。" % ROOT_LAYER)


if IN_RHINO:
    main()
