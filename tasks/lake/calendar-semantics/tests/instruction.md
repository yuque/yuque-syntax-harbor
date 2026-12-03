阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 外层容器与内部日程项分别表示什么。
2. 展示月份、主题配色索引、事件开始/结束日期、事件标题等字段各自的作用。
3. 日历容器与日程事件的包含关系，以及各属性分别归属于哪一层。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<card type="block" name="calendar" value="data:%7B%22currentDate%22%3A20261101%2C%22colorIndex%22%3A0%2C%22schedules%22%3A%7B%2220261110%22%3A%5B%7B%22id%22%3A%22yfm-calendar-event-1%22%2C%22start%22%3A20261110%2C%22end%22%3A20261112%2C%22colorIndex%22%3A0%2C%22title%22%3A%22%E8%AF%84%E5%AE%A1%22%7D%5D%7D%2C%22__spacing%22%3A%22both%22%2C%22id%22%3A%22yfm-calendar-1-1%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card>
```
