阅读下面的 Yuque Markdown，说明：
1. `image-gallery-card` 和 `image-gallery-item` 分别表示什么。
2. `showType`、`src`、`title`、`link` 各自的作用，以及 `carouselWithThumb` 的含义。
3. 图集与图片项的包含关系、图片数量，以及展示方式和各图片属性的作用范围。第二项未设置 `link` 表示什么？

只解释语法，不需要复述具体标题或地址，也不需要访问图片。

```html
<image-gallery-card showType="carouselWithThumb">
<image-gallery-item src="https://example.com/1.jpg" title="封面" link="https://example.com/post"/>
<image-gallery-item src="https://example.com/2.jpg" title="内页"/>
</image-gallery-card>
```
