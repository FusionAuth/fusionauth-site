import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';

function convertToRSS(post) {
  return {
    title: post.data.title || 'uh-oh, no title',
    // rss pubDate is the publication date, so an update doesn't resurface the article
    pubDate: post.data.datePublished,
    description: post.data.description || 'uh-oh, no desc',
    link: `/articles/${post.id}`,
    author: post.data.author,
    categories: post.data.section? post.data.section.split(",").map(item => item.trim()) : [],
  }
}

export async function GET(context) {
  const articles = await getCollection('articles', ({ id }) => id !== 'index' && !id.endsWith('/index'));
  return rss({
    title: "FusionAuth Articles",
    description: "The FusionAuth articles offer all kinds of insight on software development, authentication and the FusionAuth product.",
    site: context.site,
    trailingSlash: false,
    items: articles.map(convertToRSS)
  });
}

