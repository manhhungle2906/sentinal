# API Sentinel — Hướng dẫn cho người chưa từng dùng code

> Tài liệu này giải thích sản phẩm **không dùng thuật ngữ lập trình**. Nếu bạn
> chưa bao giờ viết code, đọc tài liệu này là đủ.
>
> Nếu bạn đã biết code rồi và chỉ cần hướng dẫn trình bày cho giảng viên, hãy
> đọc [presentation-guide.md](presentation-guide.md).

---

## Mục lục

| Phần | Nội dung |
|---|---|
| [1. Sản phẩm này làm gì](#1-sản-phẩm-này-làm-gì) | Trả lời bằng ví dụ đời thường |
| [2. Bốn bước của sản phẩm](#2-bốn-bước-của-sản-phẩm) | Luồng hoạt động từ A đến D |
| [3. Service là gì và sản phẩm có mấy service](#3-service-là-gì-và-sản-phẩm-có-mấy-service) | Bản đồ 5 service, luồng dữ liệu, vì sao tách |
| [4. "API" nghĩa là gì](#4-api-nghĩa-là-gì) | Giải thích từ ngữ khó nhất |
| [5. Ba loại hành vi bị phát hiện](#5-ba-loại-hành-vi-bị-phát-hiện) | Ba cảnh báo, bằng ngôn ngữ đời thường |
| [6. Một cảnh báo trông như thế nào](#6-một-cảnh-báo-trông-như-thế-nào) | Đọc hiểu alert mà không cần code |
| [7. Chứng minh bằng cách tự làm](#7-chứng-minh-bằng-cách-tự-làm) | Tự tạo dữ liệu và xem kết quả |
| [8. Vì sao sản phẩm này đáng tin](#8-vì-sao-sản-phẩm-này-đáng-tin) | Kiểm chứng, không chỉ hứa |
| [9. Sản phẩm này không làm gì](#9-sản-phẩm-này-không-làm-gì) | Ranh giới rõ ràng |
| [10. Bảng thuật ngữ](#10-bảng-thuật-ngữ) | Tra cứu nhanh |

---

## 1. Sản phẩm này làm gì

### 1.1 Bằng ví dụ đời thường

Bạn làm một ứng dụng bán hàng online. Ứng dụng của bạn có một sổ ghi mọi
giao dịch. Một sáng thứ hai bạn mở sổ ra và thấy:

> Đêm qua, có **87 lần đăng nhập thất bại** từ cùng một địa chỉ IP.
> Trong vòng 5 phút, có **64 lần truy cập bị từ chối** (lỗi 403) từ một IP khác.

Hai câu hỏi hiện ra trong đầu bạn:

1. **"Có phải ai đang cố đoán mật khẩu không?"**
2. **"Nếu có, thì họ đang nhắm vào tài khoản nào, và tôi đã làm gì với nó?"**

Đây chính xác là câu hỏi mà **API Sentinel** trả lời được — và trả lời bằng
**bằng chứng cụ thể**, không phải bằng một dòng cảnh báo chung chung.

### 1.2 Trước khi có sản phẩm này

Nếu không có hệ thống giám sát, bạn có 3 lựa chọn, và cả 3 đều tệ:

| Cách | Vấn đề |
|---|---|
| Đọc log thủ công | Hàng nghìn dòng log mỗi ngày. Mắt mỏi, và bỏ sót. |
| Đếm tay bằng script | Mỗi lần muốn xem lại phải viết lại script. Không ai làm. |
| Mua hệ thống lớn | Đắt, nặng, và cảnh báo thường không nói rõ **vì sao** nó fire. |

### 1.3 Sản phẩm này làm gì khác biệt

API Sentinel đóng vai một **trợ lý điều tra (assistant)**:

| Sản phẩm khác | API Sentinel |
|---|---|
| "Có gì đó lạ ở IP 1.2.3.4" | "5 lần đăng nhập sai từ IP 1.2.3.4 trong 2 phút. Đây là 5 dòng log cụ thể. Ngưỡng của quy tắc là 5." |
| Cảnh báo đến email, rồi quên | Ghi lại ai đã xem, ai đã gán, ai đã bình luận, kết luận là gì |
| Bạn phải tự đi tìm dữ liệu | Dữ liệu đã gắn sẵn vào cảnh báo |

> **Điểm mấu chốt:** mỗi cảnh báo đều trả lời được 3 câu hỏi:
> **Vì sao rule này fire? Bằng chứng nào đã được đếm? Ai đang điều tra nó?**

---

## 2. Bốn bước của sản phẩm

Hình dung sản phẩm là một dây chuyền 4 bước. Mỗi bước là một phần chạy
độc lập, có thể bật/tắt riêng.

```
  BƯỚC A              BƯỚC B              BƯỚC C              BƯỚC D
┌──────────┐      ┌──────────┐      ┌──────────┐      ┌──────────┐
│ API của  │      │  Ghi lại │      │  Đếm và  │      │  Cảnh    │
│ bạn      │─────▶│ vào sổ  │─────▶│  so sánh │─────▶│  báo +   │
│ (Demo    │      │ (Postgres)│      │  với     │      │  điều tra │
│  API)    │      │          │      │  ngưỡng  │      │          │
└──────────┘      └──────────┘      └──────────┘      └──────────┘
                   "dữ liệu thật"    "quy tắc"         "kết quả"
```

### Bước A — Nguồn tín hiệu

Bạn **gắn một thiết bị theo dõi** vào API của bạn. Trong bản demo, chính
**Demo API** (một cửa hàng online giả lập với vài sản phẩm) đóng vai này.

Khi có người gọi vào cửa hàng, hệ thống ghi lại:

| Ghi lên | Ví dụ | Không ghi |
|---|---|---|
| Địa chỉ IP người gọi | `203.0.113.10` | ❌ Tên người dùng, email |
| Đường dẫn (dạng mẫu) | `GET /products/{id}` | ❌ Nội dung request/response |
| Phương thức | `GET`, `POST` | ❌ Header `Authorization`, `Cookie` |
| Mã kết quả | `200`, `401`, `403` | ❌ Mật khẩu, token |
| Thời gian xử lý | `12 ms` | ❌ Dữ liệu khách hàng |

> **Vì sao chỉ ghi vậy?** Vì sản phẩm này có thể được gắn vào API **thật**
> của khách hàng. Nếu nó lưu body và mật khẩu, nó trở thành một lỗ hổng
> bảo mật mới. Nên nó chỉ lấy đúng những thứ cần để đếm.

### Bước B — Ghi vào sổ

Mọi dòng ghi lại được ghi vào **PostgreSQL** — một cơ sở dữ liệu, tức là
"một cuốn sổ ghi chép có ô, cột, chỉ số để tra cứu nhanh".

Điểm quan trọng: **bước B không phân tích gì**. Nó chỉ ghi. Nếu bước B chết,
dữ liệu vẫn được bảo toàn; nếu bước C chết, bước B vẫn nhận việc bình thường.

Sản phẩm cũng **chống gửi trùng**: nếu một dòng bị gửi lại do mạng lỗi, hệ
thống nhận ra "dòng này tôi đã có rồi" và **không** ghi thêm một lần nữa.

### Bước C — Đếm và so sánh

Một chương trình nền (gọi là **detector**) liên tục lấy dòng mới nhất ra và
đếm:

> "Trong 2 phút vừa qua, từ IP `203.0.113.10`, có bao nhiêu lần đăng nhập
> thất bại?"

Nếu con số đó **vượt ngưỡng**, nó tạo ra một cảnh báo.

Ba quy tắc cụ thể ở [phần 4](#5-ba-loại-hành-vi-bị-phát-hiện).

### Bước D — Cảnh báo và điều tra

Cảnh báo xuất hiện trên màn hình của bạn. Từ đó bạn có thể:

- **Gán** cho một đồng nghiệp ("bạn điều tra cái này")
- **Bình luận** ("tôi đã kiểm tra, đây là false positive")
- **Đổi trạng thái**: `Mới` → `Đang điều tra` → `Đã xử lý`
- Mọi thao tác đều được **ghi lại ai làm, lúc nào**

---

## 3. Service là gì và sản phẩm có mấy service

### 3.1 "Service" nghĩa là gì

Trong sản phẩm này, một **service** (dịch: **dịch vụ**) là **một chương
trình đang chạy**, có nhiệm vụ riêng, nghe cổng riêng, và có thể **chết hoặc
được khởi động lại mà không ảnh hưởng** tới những chương trình khác.

Hãy hình dung một bếp nhà hàng:

| Phần của bếp | Trong sản phẩm |
|---|---|
| Bếp nấu (làm món) | **Core API** — xử lý đăng nhập, cảnh báo, điều tra |
| Cửa giao hàng (nhận món từ bên ngoài) | **Ingestion API** — nhận dữ liệu từ API của bạn |
| Bàn soát đơn (đếm món, phát hiện bất thường) | **Detector** — đếm và tạo cảnh báo |
| Kho lưu nguyên liệu | **PostgreSQL** — nơi lưu mọi thứ lâu dài |
| Quầy lễ tân (tiếp khách, đưa đúng phòng) | **web (nginx)** — phục vụ giao diện |

Điểm mấu chốt: **mỗi service là một chương trình riêng biết chạy độc lập**.

### 3.2 Bản đồ đầy đủ

Sản phẩm có **5 service chính** + **2 service phụ trợ**:

```
                    ┌──────────────────────────────────────────┐
                    │              NGƯỜI DÙNG                  │
                    │        (trình duyệt của bạn)              │
                    └───────────────────┬──────────────────────┘
                                        │  http://localhost:8080
                    ┌───────────────────▼──────────────────────┐
                    │   web  —  nginx (cổng 8080)              │
                    │   • phục vụ giao diện React              │
                    │   • chuyển tiếp /api → core              │
                    │   • chuyển tiếp /ingest → ingest          │
                    └─────┬──────────────────────────┬─────────┘
                          │                          │
        ┌─────────────────▼────────┐   ┌────────────▼─────────────┐
        │  core  (cổng 8000)      │   │  ingest  (cổng 8001)     │
        │  Core API                │   │  Ingestion API           │
        │  • đăng nhập/đăng ký     │   │  • nhận event            │
        │  • workspace, source     │   │  • kiểm tra source key   │
        │  • xem event, cảnh báo   │   │  • ghi vào DB            │
        │  • gán, bình luận, lịch  │   │  (không cần đăng nhập)   │
        │         sử              │   │                        │
        └────────────┬────────────┘   └────────────┬─────────────┘
                     │                             │
                     │        ┌────────────────────▼────┐
                     │        │   db  —  PostgreSQL 16  │
                     │        │   (cổng 5432, nội bộ)  │
                     │        │   • security_events      │
                     │        │   • detector_jobs        │
                     │        │   • alerts, evidence     │
                     │        │   • comments, history    │
                     │        └───────────▲─────────────┘
                     │                    │
                     │        ┌───────────┴─────────────┐
                     │        │  detector (không cổng)  │
                     │        │  • lấy job pending      │
                     │        │  • chạy 3 quy tắc       │
                     │        │  • tạo cảnh báo          │
                     │        │  • ghi heartbeat        │
                     │        └─────────────────────────┘
                     │
        ┌────────────▼─────────────┐        ┌──────────────────┐
        │  migrate  (chạy 1 lần)  │        │  demo  (tuỳ chọn)│
        │  alembic upgrade head    │        │  API mẫu, tự gửi│
        └──────────────────────────┘        │  event vào ingest│
                                            └──────────────────┘
```

### 3.3 Từng service làm gì

#### `web` — người tiếp khách (nginx)

Đây là **cửa duy nhất** mà trình duyệt của bạn gọi vào. Nó làm 3 việc:

1. **Phục vụ giao diện** — trả về trang web React.
2. **Chuyển tiếp** `/api/*` → `core`, `/ingest/*` → `ingest`.
3. **Giữ "cùng một nguồn gốc" (same-origin)** — quan trọng cho bảo mật.

> **Vì sao cần "cùng một nguồn gốc"?**
> Nếu giao diện ở `sentinel.com` và API ở `api.sentinel.com`, thì trang
> `sentinel.com` có thể gửi yêu cầu đến `api.sentinel.com` — kể cả khi
> người dùng đang đăng nhập. Đó là nguồn gốc của tấn công **CSRF**.
> Giải pháp: cho mọi thứ chạy trên **cùng một địa chỉ**. Nhờ đó cookie
> phiên đăng nhập tự động bị chặn khi gửi đến nơi khác.
>
> Đó là lý do `nginx` giữ nguyên `Host` của trình duyệt:
>
> ```
> Trình duyệt gửi:   Host: localhost:8080
> nginx chuyển tiếp: Host: localhost:8080   ← giữ nguyên, không đổi thành localhost:8000
> Core kiểm tra:    origin (localhost:8080) == host (localhost:8080) ✓
> ```

#### `core` — bộ não xử lý nghiệp vụ (cổng 8000)

Đây là service mà **con người** tương tác. Nó gồm 5 nhóm chức năng:

| Nhóm | Đường dẫn | Cần đăng nhập? | Cần vai trò? |
|---|---|---|---|
| Xác thực | `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me` | — | — |
| Workspace | `/api/workspaces`, `/api/workspaces/{id}/members` | ✓ | owner (thêm thành viên) |
| Source | `/api/sources`, `/api/sources/{id}/rotate`, `/revoke` | ✓ | owner |
| Giám sát | `GET /api/events`, `/api/stats`, `/api/alerts` | ✓ | viewer trở lên |
| Điều tra | `PATCH /api/alerts/{id}`, `/comments`, `/history` | ✓ | analyst trở lên |

**Ba lớp kiểm soát** mỗi request đi qua:

```
  Request
     │
     ├─▶ [1] get_current_user   — có cookie phiên hợp lệ không?
     │        không → 401
     │
     ├─▶ [2] require_same_origin + require_csrf   — request đến từ đúng trang?
     │        không → 403
     │
     └─▶ [3] resolve_workspace — người này có thuộc workspace không? đúng vai?
              không thuộc → 404
              sai vai   → 403
```

#### `ingest` — cửa nhận hàng (cổng 8001)

Service này **cố ý đơn giản và cô lập**:

- **Không có** đăng nhập, không cookie, không CSRF, không workspace.
- Chỉ cần một thứ: **source key** đúng trong header `X-Source-Key`.
- Chỉ làm **3 việc**: xác thực → kiểm tra dữ liệu hợp lệ → ghi vào DB.

```python
# backend/sentinel/ingest/routers/events.py
source = authenticate_source(db, x_source_key)   # sai key → 401
...
event = SecurityEvent(source_id=source.id, ...)   # tạo dòng ghi chép
db.add(event)
db.add(DetectorJob(event_id=event.id, status="pending"))  # tạo VIỆC cần phân tích
db.commit()   # ← ghi cả hai CÙNG LƯỢC
```

> **Điểm mấu chốt:** dòng ghi chép và "việc cần phân tích" được ghi trong
> **cùng một giao dịch** (`db.commit()`). Nghĩa là không bao giờ có tình huống
> "có dòng ghi chép nhưng không ai đi phân tích" hoặc "có việc nhưng trỏ
> tới một dòng không tồn tại". Đây là điều kiện cần thiết để hệ thống **không
> bỏ sót** sự kiện.

#### `detector` — người soát đơn (không có cổng)

Đây là service **không có cổng HTTP** — không ai gọi nó. Nó tự chạy vòng lặp:

```
  ┌──► lấy 50 job "pending" từ DB (kèm khóa, để không lấy trùng)
  │      │
  │      ├─ không có job → ngủ 1 giây → quay lại
  │      │
  │      └─ có job → xử lý TỪNG job:
  │            │
  │            ├─ lấy event tương ứng
  │            ├─ chạy 3 quy tắc (đếm trong cửa sổ thời gian)
  │            ├─ quy tắc nào vượt ngưỡng → tạo alert + link evidence
  │            └─ đánh dấu job "done"  ← TẤT CẢ TRONG 1 GIAO DỊCH
  │
  └──────────────────────────────────────────────────────────┘
```

**Vì sao tách riêng thay vì cho `core` làm luôn?**

Đây là câu hỏi giảng viên hay hỏi. Ba lý do:

| Lý do | Giải thích |
|---|---|
| **Tải khác nhau** | `core` phải trả lời nhanh cho người dùng. `detector` đếm trên hàng nghìn dòng — việc nặng. Gộp lại thì một đợt tính toán nặng sẽ làm trình duyệt của bạn bị lag. |
| **Tần suất khác nhau** | `core` trả lời khi có người hỏi. `detector` chạy liên tục, cả ngày. |
| **Rủi ro khác nhau** | Nếu `detector` lỗi (vòng lặp vô hạn, bộ nhớ tràn), nó chết → job vẫn `pending` → khởi động lại là xong. Nếu gộp vào `core`, cả trang web sập. |

#### `db` — kho lưu trữ (cổng 5432)

Cổng này **không mở ra ngoài** (`expose`, không phải `ports`). Chỉ service trong
cùng mạng Compose mới gọi được. 13 bảng, tổng cộng:

| Bảng | Chứa gì | Dùng bởi |
|---|---|---|
| `users`, `sessions` | Người dùng, phiên đăng nhập | core |
| `workspaces`, `memberships` | Không gian làm việc, ai ở vai nào | core |
| `api_sources` | Nguồn API + dấu vân tay chìa khóa | core, ingest |
| `security_events` | Dòng ghi chép sự kiện | ingest (ghi), detector (đọc), core (đọc) |
| `detector_jobs` | "Việc cần phân tích" | ingest (tạo), detector (xử lý) |
| `alerts`, `alert_evidence` | Cảnh báo + bằng chứng | detector (tạo), core (đọc) |
| `alert_comments`, `alert_history` | Bình luận + lịch sử | core |
| `detector_heartbeat` | "Tôi vẫn còn sống" | detector (ghi), healthcheck (đọc) |

#### `migrate` — chủ sở hữu duy nhất của cấu trúc

Một service chạy **đúng một lần** rồi thoát. Nhiệm vụ: `alembic upgrade head`
— nâng cấp cấu trúc bảng lên phiên bản mới nhất.

```
  db healthy ──▶ migrate chạy (thành công) ──▶ core, ingest, detector khởi động
```

Ba service kia **phải chờ** `migrate` thành công (`service_completed_successfully`)
— không thì chúng sẽ query vào bảng chưa tồn tại.

> **Vì sao chỉ một chủ sở hữu?** Nếu 3 service cùng chạy migration, chúng sẽ
> tranh nhau tạo bảng. Có một chủ sở hữu duy nhất thì thứ tự luôn rõ ràng.

#### `demo` — API mẫu (tùy chọn)

Chỉ chạy khi bật profile `demo`. Nó là một cửa hàng online giả lập có vài sản
phẩm, và **middleware** của nó tự gửi metadata mỗi lần có request:

```python
# demo/app.py — middleware tự báo cáo
@app.middleware("http")
async def emit_event(request: Request, call_next):
    response = await call_next(request)
    ...
    await publish_event(...)   # gửi vào ingest
```

Đây là bằng chứng rõ ràng: **một request thật của Demo API đi qua ingestion và
xuất hiện trong Event Explorer**.

### 3.4 Luồng dữ liệu đầy đủ của một request

Đây là điều giảng viên muốn xem nhất. Giả sử có người dùng gọi `GET /api/products`:

```
  ① Trình duyệt
     │  GET /api/products
     ▼
  ② web (nginx)                         ← cùng nguồn gốc, giữ Host
     │  proxy_pass → core
     ▼
  ③ core                                ← xác thực session, kiểm tra workspace
     │  đọc trong DB
     ▼
  ④ db (PostgreSQL)                      ← trả về dữ liệu
     │
     ▼
  ③ core → ② web → ① Trình duyệt         ← HTML/JSON về người dùng
```

Và đồng thời, ở một luồng **khác**:

```
  ① API của bạn (hoặc Demo API)
     │  POST /ingest/v1/events
     │  X-Source-Key: sn_...
     ▼
  ② ingest                               ← xác thực key, kiểm tra hợp lệ
     │  INSERT security_events + detector_jobs  (1 giao dịch)
     ▼
  ③ db (PostgreSQL)
     │
     │   ← detector lấy job pending, đếm, tạo alert
     ▼
  ④ web → Trình duyệt                    ← bạn thấy cảnh báo
```

> **Hai luồng này độc lập nhau.** Khi bạn bấm "Refresh" trên trang Alerts, trang
> web chỉ **đọc** — nó không kích hoạt phân tích. Phân tích luôn chạy ở
> `detector`.

### 3.5 Vì sao dùng chung một database

Đây là **đánh đổi có chủ đích** (xem thêm
[architecture.md](architecture.md#1-service-boundaries)):

**Được gì:**
- Cấu trúc dữ liệu là **một nguồn sự thật duy nhất** — không phải đồng bộ 3 nơi.
- Cảnh báo và bằng chứng được ghi trong **cùng giao dịch** với event → không
  bao giờ có cảnh báo mà không bằng chứng.
- Dashboard là **một câu SQL nối bảng thuần** — code nhiều hơn, code nhiều hơn
  vẽ sơ đồ.

**Mất gì:**
- Đổi cấu trúc bảng thì phải nâng cấp cả 3 service cùng lúc.
- Nếu `db` sập, cả 3 service cùng sập.

**Vì sao chấp nhận:** sản phẩm này làm bởi **một người**, và `db` chỉ có 1
bản. Nếu tách hoàn toàn (database-per-service), sẽ phải thiết kế cách giữ
cảnh báo và bằng chứng khớp nhau giữa 3 nơi, và phải theo dõi thêm 3 hệ
thống dữ liệu. Quá nhiều máy móc cho một nhóm một người.

### 3.6 Vì sao tách `core` và `ingest` là quan trọng nhất

Đây là ranh giới quan trọng nhất trong toàn bộ kiến trúc.

**Nếu gộp làm một**, thì:

| Vấn đề | Hậu quả |
|---|---|
| Source key và cookie phiên dùng chung một cổng | Chìa khóa của máy có thể đọc dữ liệu của người |
| Ingestion phải qua CSRF/same-origin | API của bạn (máy, không phải trình duyệt) sẽ không gọi được |
| Ingestion chậm sẽ chặn trang web | Một đợt gửi hàng loạt làm trang web lag |
| Rate limit đăng nhập và ingestion lẫn nhau | Một nguồn gửi nhiều sẽ khóa chính người dùng |

**Khi tách**, mỗi service có bộ kiểm soát riêng:

```
  ingest:  [xác thực source key] → [kiểm tra hợp lệ] → [giới hạn tần suất]
  core:    [xác thực session]   → [CSRF + same-origin] → [phân vai]
```

### 3.7 Health check — mỗi service tự báo "tôi còn sống"

Mỗi service đều có một cách riêng để chứng minh mình còn hoạt động:

| Service | Cách kiểm tra | Ý nghĩa |
|---|---|---|
| `core` | `GET /health/live` | Tiến trình còn chạy, trả lời được |
| `ingest` | `GET /health/live` | Như trên |
| `web` | `GET /healthz` | nginx còn chạy |
| `detector` | `python -m sentinel.detector.healthcheck` | **Heartbeat trong DB còn mới** (< 60 giây) |
| `db` | `pg_isready` | PostgreSQL còn chạy |

> **Vì sao detector cần kiểm tra kiểu riêng?** Vì nó **không có cổng HTTP**.
> Nó ghi thời điểm "tôi vẫn còn sống" vào DB. Healthcheck đọc con số đó,
> trả về 0 (khỏe) nếu còn mới, 1 (hỏng) nếu đã cũ. Đây là cách **duy nhất**
> để biết detector có đang chạy hay không — vì không có cách nào khác.
> Nếu detector chết, container của nó bị đánh dấu unhealthy → orchestrator
> khởi động lại.

### 3.8 Bản deploy thật: 4 process trong 1 container

Ở máy bạn (Docker Compose) có **7 container**. Nhưng trên Render (free tier)
không có background worker, nên cả 4 runtime gộp vào **1 container**:

```
  deploy/entrypoint.sh — chạy 4 process OS khác nhau
    ① alembic upgrade head               (chạy 1 lần, xong thoát)
    ② uvicorn sentinel.core.app         → cổng 8000
    ③ uvicorn sentinel.ingest.app       → cổng 8001
    ④ python -m sentinel.detector.worker (không cổng)
    ⑤ nginx -g "daemon off;"            → cổng 8080
```

Chúng vẫn là **4 chương trình riêng biết chạy độc lập**, chỉ là đóng gói
cùng nhau. Nếu detector chết, `wait -n` trong script báo lỗi → orchestrator
khởi động lại container → mọi job đang chờ được xử lý lại.

> **Tại sao gộp?** Vì Render free tier không cho chạy background worker.
> Compose (7 container) là **hình dạng tham chiếu** (reference shape) — đây là
> hình dạng đúng, và là hình dạng bạn nên hiểu trước tiên.

## 4. "API" nghĩa là gì

Đây là từ khó duy nhất có thể khiến người mới bị ngợp. Giải thích bằng ví dụ
duy nhất:

### 4.1 API là "quầy cửa sổ có quầy giao dịch"

Hãy tưởng tượng một quán cà phê:

```
  KHÁCH                        QUÁN
  ─────                        ─────
  gọi món  ──────────────▶   nhân viên nhận đơn
                              (nguyên liệu, cách pha)
                              làm cà phê
  nhận cà phê ◀──────────────  đặt cà phê lên bàn
```

**API** chính là **quầy cửa sổ đó**. Mỗi API là một cách "gọi vào một chỗ
để làm việc gì đó rồi nhận kết quả về".

- Quán cà phê = **máy chủ** (server) — nơi giữ dữ liệu và xử lý logic
- Món khách gọi = **request** (yêu cầu)
- Món nhân viên làm = **response** (phản hồi)
- Công thức pha = **quy tắc xử lý** (code)

### 4.2 Ví dụ cụ thể với sản phẩm này

Trong sản phẩm này có **ba quầy cửa sổ**, và mỗi quầy phục vụ một nhóm
người khác nhau:

| Quầy | Ai gọi | Dùng để làm gì |
|---|---|---|
| **Core API** | Trình duyệt của bạn và đồng nghiệp | Đăng nhập, xem cảnh báo, bình luận, gán việc |
| **Ingestion API** | API của bạn (chương trình gửi dữ liệu) | Gửi "có người vừa gọi vào" |
| **Detector** | Không ai gọi — nó tự chạy | Đếm và tạo cảnh báo |

Điểm cần hiểu: **Core API và Ingestion API là hai quầy khác nhau**, ở hai
cửa khác nhau, với hai chìa khóa khác nhau.

```
  Trình duyệt  ──cookie đăng nhập──▶  Core API      (quầy cho người)
  API của bạn ──X-Source-Key──────▶  Ingestion API (quầy cho máy)
```

Vì sao tách? Vì **rủi ro khác nhau**:

- Core API xử lý dữ liệu nhạy cảm (ai đang điều tra gì) → cần phân quyền
  cẩn thận, đăng nhập, phân vai.
- Ingestion API chỉ nhận dữ liệu thô, chỉ cần một **mã nguồn** (source key)
  đúng là cho vào. Không cần biết người gọi là ai.

Nếu gộp làm một, chìa khóa của máy sẽ có thể đọc dữ liệu của người — hoặc
ngược lại.

### 4.3 "Source key" là gì

Khi bạn gắn theo dõi một API, hệ thống đưa cho bạn một **chuỗi ký tự dài**
kiểu:

```
sn_cbec86a3f9e4d7b8a1c...
```

Đó là **chìa khóa**. API của bạn gửi kèm chìa khóa này mỗi lần báo tin.

Đặc điểm quan trọng của thiết kế này:

- Chìa khóa được **hiện đúng một lần** lúc tạo. Sau đó chỉ còn một đoạn
  mã ngắn (ví dụ `sn_cbec86`) để nhận biết.
- Trong hệ thống chỉ lưu **dấu vân tay** của chìa khóa, không lưu chính nó.
  Nghĩa là lấy được toàn bộ cơ sở dữ liệu cũng **không dựng lại được** chìa
  khóa để giả mạo.
- Đổi chìa khóa (rotate) → chìa khóa cũ chết **ngay lập tức**, không có
  khoảng hở.

---

## 5. Ba loại hành vi bị phát hiện

Đây là phần lõi. Ba quy tắc, mỗi quy tắc bắt một kiểu hành vi khác nhau.

### 5.1 Bảng tổng quan

| Quy tắc | Bắt hành vi gì | Ngưỡng | Trong bao lâu | Mức độ |
|---|---|---:|---:|---|
| `failed_login_burst` | Đăng nhập sai liên tiếp | 5 lần | 2 phút | Cao |
| `high_request_volume` | Tải quá nhiều request | 101 lần | 1 phút | Trung bình |
| `repeated_access_denial` | Bị từ chối truy cập nhiều lần | 10 lần | 5 phút | Trung bình |

Đọc bảng bằng ngôn ngữ đời thường:

> - "5 lần đăng nhập sai trong 2 phút" → người đó đang **đoán mật khẩu**.
> - "101 lần gọi trong 1 phút" → có thể đang **quét tìm lỗ hổng**.
> - "10 lần bị từ chối trong 5 phút" → người đó **không có quyền** và đang
>   cố lấy.

### 5.2 Vì sao "101" mà không phải "100"

Để **cân bằng giữa báo động giả và bỏ sót**:

- Ngưỡng quá thấp (ví dụ 10) → bình thường cũng báo động → mọi người sẽ tắt
  thông báo → hệ thống vô dụng.
- Ngưỡng quá cao (ví dụ 10.000) → lúc tấn công thật cũng không báo.

101 được chọn vì nó **chỉ vượt** mức 100 mà một người dùng hợp lệ có thể tạo
ra. Giá trị này **cấu hình được** qua biến môi trường — không hard-code.

### 5.3 Quy tắc đếm tách riêng từng IP

Đây là một quyết định thiết kế quan trọng:

> 100 lần gọi từ IP A + 5 lần gọi từ IP B **không** tạo ra cảnh báo.

Vì sao? Vì nếu gộp, một văn phòng có 200 nhân viên dùng chung một địa chỉ
IP sẽ liên tục bị báo động giả. Ngược lại, nếu tính riêng, thì một kẻ tấn
công đổi IP liên tục sẽ **né** được. Sản phẩm chọn tính riêng theo IP
vì đây là mô hình tấn công phổ biến nhất (credential stuffing — đoán mật khẩu
hàng loạt từ một máy), và nó cũng là thứ **có thể chứng minh được**.

### 5.4 Chỉ báo khi **vượt** ngưỡng, không báo lặp lại

Giả sử 200 lần gọi trong 1 phút. Hệ thống **không** tạo 100 cảnh báo. Nó
tạo **đúng 1 cảnh báo** — tại thời điểm số đếm chuyển từ 100 lên 101.

Sau đó, cùng IP đó bị "tạm hoãn" trong 1 phút (đúng bằng độ dài cửa sổ của
quy tắc). Hết thời gian đó, cần một lần **vượt ngưỡng mới** mới sinh cảnh
báo tiếp theo.

**Vì sao quan trọng?** Vì nếu không, một đợt tấn công lớn sẽ làm ngập hộp
thư và mỗi cảnh báo lại giống hệt nhau — không ai đọc nổi.

### 5.5 Một điểm tinh tế: thời điểm nào được tính

Quy tắc đếm theo **thời điểm hệ thống nhận được** (khi dữ liệu tới), **không**
theo thời điểm client gửi.

Hệ quả thực tế: nếu một đợt dữ liệu bị **gửi trễ** (mạng chập chờn, retry),
hệ thống sẽ thấy nó như một burst **đến cùng lúc**, và cảnh báo sẽ phản ánh
**tốc độ đến** chứ không phải tốc độ thực của lưu lượng lịch sử.

Đây là hành vi **đúng đắn và có chủ đích**: bạn muốn biết *lúc này đang có gì
đó xảy ra*, chứ không phải *hôm thứ ba tuần trước có gì xảy ra*.

---

## 6. Một cảnh báo trông như thế nào

Đây là màn hình quan trọng nhất của sản phẩm. Hãy đọc nó như một **biên bản
điều tra** — vì đó đúng là nó.

### 6.1 Phần "Vì sao rule này fire"

| Ô | Nghĩa là gì | Ví dụ |
|---|---|---|
| **Rule condition** | Quy tắc nào đã kích hoạt | `failed_login_burst` |
| **Actual count** | Số lần thực sự được đếm | `5` |
| **Threshold** | Ngưỡng của quy tắc | `5` |
| **Window** | Cửa sổ thời gian | `120 giây` |
| **Interval start** | Bắt đầu cửa sổ | `18:13:46` |
| **Interval end** | Kết thúc cửa sổ | `18:15:46` |
| **Source** | API nào bị ảnh hưởng | `Login Gateway` |

**Đây là "bằng chứng đóng băng".** Các con số này được ghi lại **đúng tại
thời điểm phát hiện** và không bao giờ thay đổi. Nếu 5 phút sau lưu lượng
tăng lên 300 lần, cảnh báo vẫn ghi `5` — vì nó là ảnh chụp của thời điểm
phát hiện, không phải con số chạy theo thời gian thực.

### 6.2 Phần "Evidence" — bằng chứng từng dòng

Đây là phần **quan trọng nhất và là khác biệt thật sự** so với mọi hệ thống
cảnh báo khác:

```
  Received              IP              Route            Method  Status  Type
  18:15:42 19/11/2026   198.51.100.50   /api/auth/login  POST    401     login_failed
  18:15:43 19/11/2026   198.51.100.50   /api/auth/login  POST    401     login_failed
  18:15:44 19/11/2026   198.51.100.50   /api/auth/login  POST    401     login_failed
  18:15:45 19/11/2026   198.51.100.50   /api/auth/login  POST    401     login_failed
  18:15:46 19/11/2026   198.51.100.50   /api/auth/login  POST    401     login_failed
```

Bạn có thể **đọc và kiểm chứng** từng dòng. Không phải "có vẻ bất thường" —
mà là 5 dòng cụ thể, mỗi dòng có thời gian, IP, đường dẫn, mã lỗi.

### 6.3 Phần "Lịch sử điều tra"

```
  status changed      new → investigating        Demo Owner · 18:24:00
  commented                                  Demo Owner · 18:24:11
  assignee changed     — → 1da704b1-…            Demo Owner · 18:24:18
  status changed      investigating → resolved  Demo Owner · 18:24:23
```

Đây là **sổ ghi ai làm gì**. Sau này, khi có sự cố, ai cũng biết chính xác
lịch sử. Đây là thứ bạn cần khi điều tra sự cố nội bộ.

### 6.4 Vì sao "resolved" là trạng thái cuối

Sau khi một cảnh báo đã `Resolved` hoặc `False positive`, nó **không đổi
được nữa**. Vì sao?

Vì nếu ai đó sửa được cảnh báo đã đóng, thì lịch sử điều tra sẽ mất ý
nghĩa — và mất đúng thứ giá trị nhất của sản phẩm này.

---

## 7. Chứng minh bằng cách tự làm

Không cần tin lời tôi. Bạn có thể tự tạo dữ liệu và tự xem kết quả.

### 7.1 Cách nhanh nhất: dùng trình duyệt

Trình duyệt có sẵn cả cảnh báo thật. Bạn chỉ cần:

1. Mở <https://sentinel-web-ryxl.onrender.com>
2. Đăng nhập: `demo@apisentinel.dev` / `Sentinel-demo-password-2026!`
3. Bấm tab **Alerts**
4. Bấm vào một cảnh báo bất kỳ
5. Đọc phần "Why this fired" và bảng Evidence

### 7.2 Cách tự tạo dữ liệu mới

Bạn muốn thấy hệ thống **tự phát hiện** một đợt tấn công, không chỉ xem dữ
liệu có sẵn. Làm theo 4 bước:

**Bước 1** — mở Terminal, đi tới thư mục dự án:

```sh
cd /Users/hungle/Desktop/Sentinal_AI
```

**Bước 2** — chạy lệnh này. Nó đăng nhập vào hệ thống đang chạy, tạo 3 nguồn
API và gửi dữ liệu giả lập:

```sh
backend/.venv/bin/python scripts/seed_live.py \
  --base-url https://sentinel-web-ryxl.onrender.com
```

**Bước 3** — đọc kết quả in ra. Bạn sẽ thấy:

```
PASS  register or login: status 200
PASS  workspace: 234abda7-82a7-4ade-80ee-5983ac9ef6b1
PASS  source 'Demo API': status 200
PASS  source 'Login Gateway': status 200
PASS  source 'Partner API': status 200
PASS  ordinary traffic submitted
PASS  failed_login_burst scenario submitted
PASS  high_request_volume scenario submitted: 104/104 accepted
PASS  repeated_access_denial scenario submitted
PASS  alert failed_login_burst
PASS  alert high_request_volume
PASS  alert repeated_access_denial
```

Dòng `PASS  alert failed_login_burst` nghĩa là: hệ thống đã **tự phát hiện**
đợt đăng nhập sai và tạo cảnh báo.

**Bước 4** — tải lại trang (nhấn F5) và bấm tab **Alerts**. Bạn sẽ thấy
3 cảnh báo mới.

### 7.3 Tự kiểm chứng "ngưỡng có thật không"

Đây là phép thử hay nhất, và nó cho thấy sản phẩm **không báo động bừa**:

```sh
backend/.venv/bin/python - <<'PY'
import sys, uuid, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, "scripts")
from seed_live import Client

BASE = "https://sentinel-web-ryxl.onrender.com"
c = Client(BASE)
c.post("/api/auth/login", body={
    "email": "demo@apisentinel.dev",
    "password": "Sentinel-demo-password-2026!"})
ws = c.get("/api/workspaces")[1][0]["id"]
h = {"X-Workspace-Id": ws}
partner = [s for s in c.get("/api/sources", headers=h)[1]
           if s["label"] == "Partner API"][0]
key = c.post_csrf(f"/api/sources/{partner['id']}/rotate", headers=h)[1]["ingestion_key"]

def burst(ip, n, route):
    def send(i):
        Client(BASE).post("/ingest/v1/events", body={
            "event_id": str(uuid.uuid4()), "event_type": "request",
            "occurred_at": "2026-01-01T00:00:00Z", "source_ip": ip,
            "route_template": route, "method": "GET", "status_code": 200,
            "duration_ms": 3}, headers={"X-Source-Key": key})
    with ThreadPoolExecutor(max_workers=16) as pool:
        list(pool.map(send, range(n)))

burst("198.51.100.201", 100, "/api/under-volume")   # 100 < 101
burst("198.51.100.202",   4, "/api/under-login")    #   4 <   5
burst("198.51.100.203",   9, "/api/under-denial")   #   9 <  10

print("submitted, waiting 25s for the detector...")
time.sleep(25)
alerts = c.get("/api/alerts?limit=200", headers=h)[1]
for ip, label in [("198.51.100.201", "volume 100/101"),
                  ("198.51.100.202", "login    4/5"),
                  ("198.51.100.203", "denial   9/10")]:
    hit = [a for a in alerts if a["source_ip"] == ip]
    print(f"  {label:14} -> {'ALERT FIRED (WRONG)' if hit else 'no alert (correct)'}")
PY
```

Kết quả thật đã đo:

```
  volume 100/101 -> no alert (correct)
  login    4/5   -> no alert (correct)
  denial   9/10  -> no alert (correct)
```

**Đọc kết quả này:** 100 lần gọi (dưới ngưỡng 101) → không cảnh báo. 4 lần (dưới
ngưỡng 5) → không cảnh báo. 9 lần (dưới ngưỡng 10) → không cảnh báo.

Một hệ thống cảnh báo "ngây thơ" sẽ báo động cả 3 trường hợp. Sản phẩm này
**không** — nó thực sự so sánh với ngưỡng.

### 7.4 Chứng minh "người ngoài không thấy được"

```sh
backend/.venv/bin/python - <<'PY'
import sys
sys.path.insert(0, "scripts")
from seed_live import Client

c = Client("https://sentinel-web-ryxl.onrender.com")
c.post("/api/auth/register", body={
    "email": "outsider@apisentinel.dev",
    "password": "Sentinel-outsider-2026!"})
c.post("/api/auth/login", body={
    "email": "outsider@apisentinel.dev",
    "password": "Sentinel-outsider-2026!"})
h = {"X-Workspace-Id": "234abda7-82a7-4ade-80ee-5983ac9ef6b1"}
print("alerts  :", c.get("/api/alerts", headers=h)[0])
print("sources :", c.get("/api/sources", headers=h)[0])
print("events  :", c.get("/api/events", headers=h)[0])
PY
```

```
alerts  : 404
sources : 404
events  : 404
```

`404` nghĩa là **"không tồn tại"** — hệ thống cố tình **không** tiết lộ rằng
workspace đó có thật. Nếu trả `403` ("cấm"), người lạ có thể dò ra bằng cách
thử từng ID. `404` chặn việc đó.

### 7.5 Chạy toàn bộ bộ kiểm thử

Đây là cách bạn chứng minh sản phẩm **đã được kiểm tra**, không chỉ "chạy
được":

```sh
cd /Users/hungle/Desktop/Sentinal_AI
backend/.venv/bin/python scripts/verify.py --suite all
```

Kết quả mong đợi:

```
PASS  ruff format --check (exit 0)
PASS  ruff check (exit 0)
PASS  pytest (unit tests only) (exit 0)
PASS  frontend install (exit 0)
PASS  frontend lint (exit 0)
PASS  frontend typecheck (exit 0)
PASS  frontend unit tests (exit 0)
PASS  frontend production build (exit 0)
PASS  compose up (the stack is healthy)
PASS  smoke check (exit 0)
PASS  dev proxy origin check (exit 0)
PASS  playwright browser checks (exit 0)
all steps passed
```

> **Chạy trên máy bạn cần Docker Desktop.** Lệnh này dựng một hệ thống
> riêng trong container, chạy kiểm thử, rồi **xoá sạch** những gì nó tạo ra.
> Nó không đụng tới dữ liệu của bạn.

---

## 8. Vì sao sản phẩm này đáng tin

### 8.1 Mọi thứ đều được kiểm chứng bằng số liệu thật

| Hạng mục | Kết quả |
|---|---|
| Kiểm thử backend | **73 test** (đơn vị + tích hợp PostgreSQL) |
| Kiểm thử giao diện | **8 test** |
| Kiểm thử trình duyệt | **6 kịch bản** tự động, chạy trên hệ thống thật |
| CI trên GitHub | **5/5 job xanh** |
| Kiểm tra trên production | smoke **8/8**, thử nghiệm đầy đủ **PASS** |

### 8.2 Đã chạy thật trên internet, không chỉ trên máy

Sản phẩm đang chạy tại <https://sentinel-web-ryxl.onrender.com> với cơ sở dữ
liệu PostgreSQL thật trên Neon. Mọi thứ trong tài liệu này được đo trên
chính hệ thống đó.

### 8.3 Sản phẩm nói "không" khi cần

| Câu hỏi | Sản phẩm trả lời |
|---|---|
| Cảnh báo này có nghĩa là đã bị tấn công? | **Không.** Nó nghĩa là "một mẫu đã vượt ngưỡng". |
| Địa chỉ IP là bằng chứng danh tính? | **Không.** Nó chỉ là *telemetry* — thông tin đo được, có thể bị giả mạo. |
| Có tự chặn tấn công không? | **Không.** Nó quan sát và giải thích, không can thiệp. |
| Cảnh báo có chứa dữ liệu khách hàng không? | **Không.** Không body, không mật khẩu, không token. |
| Có tự học phân biệt bình thường/bất thường? | **Không.** Ba quy tắc cố định, giải thích được. |

> Câu trả lời "không" ở đây không phải điểm yếu — đó là **sự trung thực**.
> Một sản phẩm bảo "tôi phát hiện mọi cuộc tấn công" thì đáng nghi. Một sản
> phẩm bảo "tôi phát hiện 3 mẫu hành vi này, và đây là bằng chứng, và đây là
> giới hạn của tôi" thì đáng tin.

### 8.4 Bốn câu hỏi khó mà giảng viên có thể hỏi

<details>
<summary><b>"Vì sao dùng chung một cơ sở dữ liệu mà không tách riêng?</b></summary>

Ingestion (ghi dữ liệu) và Detection (phân tích) là **hai việc tách biệt
thật sự**: chạy ở hai process riêng, restart độc lập, health check riêng.
Nhưng chúng dùng chung một bảng dữ liệu, nên đổi cấu trúc bảng thì phải
nâng cấp cả hai cùng lúc.

Đây là **đánh đổi có chủ đích**: nếu tách hoàn toàn, mỗi lần đổi cấu trúc là
một pipeline migration riêng, phải thiết kế cách giữ cảnh báo và bằng chứng
khớp nhau giữa hai nơi, và phải theo dõi thêm một hệ thống nữa — quá nhiều
máy móc cho một nhóm một người.

Lợi ích đổi lại: cấu trúc dữ liệu là nguồn sự thật duy nhất, cảnh báo và
bằng chứng nằm trong **cùng một giao dịch** với event, và số liệu dashboard
là một câu SQL nối bảng thuần.
</details>

<details>
<summary><b>"Nếu detector chết giữa chừng thì sao?</b></summary>

- Event và "việc cần phân tích" được ghi trong **cùng một giao dịch** → không
  bao giờ có event mà không có việc, hoặc việc trỏ tới event không tồn tại.
- Lỗi tạm thời → hủy giao dịch, giữ việc ở trạng thái chờ, thử lại với
  khoảng nghỉ tăng dần.
- Quá số lần cho phép → đánh dấu hỏng, kèm thông báo **không chứa bí mật**.
- Khi container khởi động lại, các việc đang chờ được ghi lại và tiếp tục.
  **Không event nào đã nhận bị mất.**
</details>

<details>
<summary><b>"Có chặn được tấn công không?</b></summary>

Không, và đó là ranh giới có chủ đích. Sản phẩm này **quan sát và giải
thích**. Để chặn traffic bạn cần một WAF ở đường vào — và cảnh báo của
Sentinel chính là thứ giúp bạn **quyết định** có nên bật chặn hay không.
</details>

<details>
<summary><b>"Đọc được dữ liệu khách hàng thật không?</b></summary>

Không. Chỉ một danh sách metadata cho phép trước. Không body, không header
`Authorization`/`Cookie`, không mật khẩu, không token. Hợp đồng nhận dữ liệu
dùng `extra="forbid"` nên một trường lạ bị **từ chối** chứ không bị bỏ qua
âm thầm. IP được lưu để đếm theo IP và để điều tra — nó là telemetry, và tài
liệu mô tả cách xoá theo chính sách giữ dữ liệu mà không làm hỏng bằng chứng.
</details>

---

## 9. Sản phẩm này không làm gì

Nói thẳng để bạn không trình bày quá tay:

**Không có (có chủ đích):**
- ❌ Chặn traffic
- ❌ Quét mạng, dò lỗ hổng, đoán mật khẩu
- ❌ Tấn công API thật
- ❌ Gửi thông báo qua email/Slack (chưa có trong bản này)
- ❌ Đăng nhập SSO, học máy phân loại
- ❌ Sửa quy tắc từ giao diện (ngưỡng đến từ cấu hình)

**Có giới hạn kỹ thuật:**
- Detector chạy **một** tiến trình → chưa scale ngang được
- Render free tier tắt máy sau 15 phút không hoạt động → lần mở đầu chờ
  khoảng 1 phút
- Không có phân tích hậu quả (root cause) tự động

---

## 10. Bảng thuật ngữ

| Từ | Nghĩa là gì (không dùng thuật ngữ lập trình) |
|---|---|
| **API** | Quầy cửa sổ để gọi vào một hệ thống khác. Xem [phần 3](#3-api-nghĩa-là-gì). |
| **Request** | Một lần gọi vào API. |
| **Response** | Kết quả trả về. |
| **Event (sự kiện)** | Một dòng ghi lại: "lúc này, có người gọi vào đường dẫn này, nhận kết quả này". |
| **Ingestion** | Quá trình **nhận** dữ liệu về và ghi vào sổ. |
| **Detector** | Chương trình nền **đếm** và **so sánh** với ngưỡng. |
| **Rule / Quy tắc** | Một điều kiện: "nếu đếm được N lần trong M giây thì báo". |
| **Threshold / Ngưỡng** | Con số N. |
| **Window / Cửa sổ** | Khoảng thời gian M. |
| **Alert / Cảnh báo** | Kết quả khi quy tắc được kích hoạt. |
| **Evidence / Bằng chứng** | Danh sách event cụ thể đã được đếm. |
| **Source (nguồn)** | Một API được giám sát. |
| **Source key** | Chìa khóa để API đó gửi dữ liệu vào hệ thống. |
| **Workspace** | Không gian làm việc, gồm nhiều người và nhiều API. Ranh giới bảo mật. |
| **Role / Vai trò** | `owner` (quản lý), `analyst` (điều tra), `viewer` (chỉ xem). |
| **Status / Trạng thái** | `new` → `investigating` → `resolved` / `false_positive`. |
| **Assignment / Gán việc** | Giao cảnh báo cho một thành viên. |
| **CSRF** | Cơ chế chắn trang web giả mạo gửi yêu cầu thay bạn. |
| **Session** | Phiên đăng nhập. Server nhớ bạn đã đăng nhập; cookie chỉ là "vé". |
| **PostgreSQL** | Cơ sở dữ liệu — nơi lưu sổ ghi chép. |
| **Migration** | Kịch bản nâng cấp cấu trúc cơ sở dữ liệu. |
| **Container / Docker** | Một hộp cách ly chạy phần mềm, đóng gói kèm mọi thứ nó cần. |
| **Reverse proxy** | Người tiếp khách ở cửa, đưa khách đến đúng phòng bên trong. |
| **CI** | Máy chạy tự động kiểm thử mỗi khi bạn đẩy code. |
| **Deploy** | Đưa code lên chạy thật trên internet. |
| **Telemetry** | Số đo đo được. Ở đây: IP người gọi là *số đo*, **không phải** bằng chứng danh tính. |

---

## Tóm tắt trong 5 câu

1. Sản phẩm **thu thập metadata** từ API bạn giám sát — không body, không mật khẩu.
2. Một chương trình nền **đếm** theo 3 quy tắc có ngưỡng rõ ràng.
3. Khi vượt ngưỡng, nó tạo cảnh báo kèm **bằng chứng từng dòng** và **lý do cụ thể**.
4. Team **cùng điều tra**: gán việc, bình luận, đổi trạng thái — mọi thao tác đều có dấu vết.
5. Nó **quan sát**, không chặn, và **nói thẳng** giới hạn của mình.

---

*Tài liệu này được cập nhật ngày 2026-12-01. Mọi số liệu trong đây đã đo
trên hệ thống đang chạy thật tại `https://sentinel-web-ryxl.onrender.com`.*
