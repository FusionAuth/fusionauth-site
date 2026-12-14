import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';

function convertToRSS(post) {
  return {
    title: post.data.title || 'uh-oh, no title',
    // rss pubDate is the publication date, so an update doesn't resurface the post
    pubDate: post.data.publish_date || '2024-08-11',
    description: post.data.description || 'uh-oh, no desc',
    // Compute RSS link from post `slug`
    // This example assumes all posts are rendered as `/articles/[slug]**` routes
    link: `/blog/${post.id}`,
    author: post.data.authors,
    categories: post.data.categories.split(",").map(item => item.trim()),
  }
}

export async function GET(context) {
  const blog = await getCollection('blog');
  const sortedPosts = blog.sort((a, b) => new Date(b.data.publish_date).getTime() - new Date(a.data.publish_date).getTime());
  return rss({
    title: "FusionAuth Blog",
    description: "The FusionAuth blog offers all kinds of insight on software development, authentication and the FusionAuth product.",
    site: context.site,
    trailingSlash: false,
    items: sortedPosts.map(convertToRSS)
  });
}

