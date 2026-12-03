'use strict';
/* Single source of truth for every editable resource.
   - `fields`   : server-side validation spec (see lib/validate.js)
   - `ui`       : hints the admin panel uses to build forms/lists automatically (served at GET /api/v1/admin/meta)
   - `public`   : columns exposed by the public API (everything else stays private) */

const ICONS = ['web', 'mobile', 'code', 'support', 'shield', 'design', 'chart', 'cloud', 'compass', 'bug'];
const STATUS = ['draft', 'published', 'archived'];
const common = {
  status: { type: 'enum', values: STATUS, default: 'draft', label: 'Status' },
  sort_order: { type: 'int', min: 0, max: 9999, default: 0, label: 'Sort order' },
};

const RESOURCES = {
  services: {
    table: 'services', singular: 'Service', plural: 'Services', slugFrom: 'name', publishable: true,
    search: ['name', 'short_description'], order: [['sort_order', 'asc'], ['name', 'asc']],
    fields: {
      name: { type: 'string', min: 3, max: 80, required: true, label: 'Service name' },
      slug: { type: 'slug', max: 120, label: 'URL slug' },
      short_description: { type: 'string', min: 30, max: 220, publishRequired: true, label: 'Short description' },
      headline: { type: 'string', max: 160, label: 'Page headline' },
      body: { type: 'text', min: 30, max: 8000, publishRequired: true, label: 'Main text' },
      problems: { type: 'stringList', maxItems: 6, itemMax: 160, label: 'Problems addressed' },
      deliverables: { type: 'stringList', maxItems: 8, itemMax: 160, label: 'Deliverables' },
      process_steps: { type: 'stringList', maxItems: 6, itemMax: 120, label: 'Process steps' },
      faqs: { type: 'qaList', maxItems: 8, label: 'FAQs' },
      icon: { type: 'enum', values: ICONS, default: 'code', label: 'Icon' },
      image_url: { type: 'image', label: 'Cover image' },
      image_alt: { type: 'string', max: 200, label: 'Image description (alt text)' },
      seo_title: { type: 'string', max: 70, label: 'SEO title' },
      seo_description: { type: 'string', max: 180, label: 'SEO description' },
      ...common,
    },
    ui: {
      columns: ['name', 'status', 'sort_order', 'updated_at'],
      groups: [
        { title: 'Basics', fields: ['name', 'slug', 'short_description', 'icon', 'status', 'sort_order'] },
        { title: 'Page content', fields: ['headline', 'body', 'problems', 'deliverables', 'process_steps', 'faqs'] },
        { title: 'Image', fields: ['image_url', 'image_alt'] },
        { title: 'SEO', fields: ['seo_title', 'seo_description'] },
      ],
      widgets: { short_description: 'textarea', body: 'textarea', problems: 'lines', deliverables: 'lines', process_steps: 'lines', faqs: 'qa', image_url: 'image', icon: 'select', status: 'select', sort_order: 'number' },
    },
    public: ['id', 'name', 'slug', 'short_description', 'headline', 'body', 'problems', 'deliverables', 'process_steps', 'faqs', 'icon', 'image_url', 'image_alt', 'seo_title', 'seo_description', 'sort_order', 'updated_at'],
  },

  projects: {
    table: 'projects', singular: 'Project', plural: 'Projects', slugFrom: 'title', publishable: true,
    search: ['title', 'summary', 'project_type'], order: [['sort_order', 'asc'], ['created_at', 'desc']],
    fields: {
      title: { type: 'string', min: 3, max: 120, required: true, label: 'Project title' },
      slug: { type: 'slug', max: 120, label: 'URL slug' },
      service_slug: { type: 'string', max: 120, label: 'Project type' },
      project_type: { type: 'string', max: 60, label: 'Custom type label' },
      summary: { type: 'string', min: 30, max: 300, publishRequired: true, label: 'Short description' },
      description: { type: 'text', max: 6000, label: 'Full description' },
      images: { type: 'imageList', maxItems: 4, label: 'Images (up to 4)' },
      link_url: { type: 'url', label: 'Project link' },
      link_label: { type: 'string', max: 40, label: 'Link button text' },
      year: { type: 'int', min: 2000, max: 2100, label: 'Year' },
      tags: { type: 'stringList', maxItems: 8, itemMax: 30, label: 'Tags' },
      is_sample: { type: 'bool', default: false, label: 'Sample / placeholder project' },
      featured: { type: 'bool', default: false, label: 'Show on home page' },
      ...common,
    },
    ui: {
      columns: ['title', 'project_type', 'status', 'featured', 'updated_at'],
      groups: [
        { title: 'Basics', fields: ['title', 'slug', 'service_slug', 'project_type', 'status', 'featured', 'sort_order'] },
        { title: 'Content', fields: ['summary', 'description', 'link_url', 'link_label', 'year', 'tags'] },
        { title: 'Images', fields: ['images'] },
        { title: 'Flags', fields: ['is_sample'] },
      ],
      widgets: { summary: 'textarea', description: 'textarea', images: 'images', tags: 'lines', service_slug: 'projectType', status: 'select', featured: 'bool', is_sample: 'bool', sort_order: 'number', year: 'number' },
      help: {
        project_type: 'Only used when Project type is "Other".',
        link_url: 'Optional. Must start with https://',
        is_sample: 'Shows a "Sample" badge on the website. Untick when this is a real, approved project.',
        featured: 'Featured projects appear in the home page section (first 4 are shown).',
      },
    },
    public: ['id', 'title', 'slug', 'service_slug', 'project_type', 'summary', 'description', 'images', 'link_url', 'link_label', 'year', 'tags', 'is_sample', 'featured', 'sort_order', 'updated_at'],
  },

  products: {
    table: 'products', singular: 'Product', plural: 'Products', slugFrom: 'name', publishable: true,
    search: ['name', 'summary', 'sector'], order: [['sort_order', 'asc'], ['name', 'asc']],
    fields: {
      name: { type: 'string', min: 2, max: 100, required: true, label: 'Product name' },
      slug: { type: 'slug', max: 120, label: 'URL slug' },
      summary: { type: 'string', min: 30, max: 240, publishRequired: true, label: 'Summary' },
      description: { type: 'text', max: 6000, label: 'Description' },
      sector: { type: 'string', max: 80, label: 'Sector' },
      lifecycle_status: { type: 'enum', values: ['concept', 'in_development', 'available', 'archived'], default: 'concept', label: 'Lifecycle' },
      cta_label: { type: 'string', max: 80, label: 'Button text' },
      cta_url: { type: 'url', allowPath: true, label: 'Button link' },
      image_url: { type: 'image', label: 'Image' },
      image_alt: { type: 'string', max: 200, label: 'Image description (alt text)' },
      disclosure: { type: 'string', max: 300, label: 'Disclosure note' },
      ...common,
    },
    ui: {
      columns: ['name', 'sector', 'lifecycle_status', 'status', 'updated_at'],
      groups: [
        { title: 'Basics', fields: ['name', 'slug', 'sector', 'lifecycle_status', 'status', 'sort_order'] },
        { title: 'Content', fields: ['summary', 'description', 'disclosure', 'cta_label', 'cta_url'] },
        { title: 'Image', fields: ['image_url', 'image_alt'] },
      ],
      widgets: { summary: 'textarea', description: 'textarea', image_url: 'image', lifecycle_status: 'select', status: 'select', sort_order: 'number' },
      help: { lifecycle_status: 'Concepts are never presented as launched products.' },
    },
    public: ['id', 'name', 'slug', 'summary', 'description', 'sector', 'lifecycle_status', 'cta_label', 'cta_url', 'image_url', 'image_alt', 'disclosure', 'sort_order', 'updated_at'],
  },

  articles: {
    table: 'articles', singular: 'Article', plural: 'Insights', slugFrom: 'title', publishable: true,
    search: ['title', 'excerpt', 'category'], order: [['published_at', 'desc'], ['created_at', 'desc']],
    fields: {
      title: { type: 'string', min: 5, max: 120, required: true, label: 'Title' },
      slug: { type: 'slug', max: 160, label: 'URL slug' },
      excerpt: { type: 'string', min: 40, max: 300, publishRequired: true, label: 'Excerpt' },
      body: { type: 'text', min: 100, max: 40000, publishRequired: true, label: 'Article text' },
      author_name: { type: 'string', min: 2, max: 120, default: 'XIX BASE team', label: 'Author' },
      category: { type: 'string', max: 80, label: 'Category' },
      tags: { type: 'stringList', maxItems: 8, itemMax: 30, label: 'Tags' },
      image_url: { type: 'image', label: 'Featured image' },
      image_alt: { type: 'string', max: 200, label: 'Image description (alt text)' },
      is_sample: { type: 'bool', default: false, label: 'Sample / placeholder article' },
      ...common,
    },
    ui: {
      columns: ['title', 'category', 'status', 'published_at', 'updated_at'],
      groups: [
        { title: 'Basics', fields: ['title', 'slug', 'author_name', 'category', 'tags', 'status'] },
        { title: 'Content', fields: ['excerpt', 'body'] },
        { title: 'Image', fields: ['image_url', 'image_alt'] },
        { title: 'Flags', fields: ['is_sample'] },
      ],
      widgets: { excerpt: 'textarea', body: 'textarea', tags: 'lines', image_url: 'image', status: 'select', is_sample: 'bool' },
      help: { body: 'Plain text. Leave a blank line between paragraphs.' },
    },
    public: ['id', 'title', 'slug', 'excerpt', 'body', 'author_name', 'category', 'tags', 'image_url', 'image_alt', 'is_sample', 'published_at', 'updated_at'],
  },

  faqs: {
    table: 'faqs', singular: 'FAQ', plural: 'FAQs', slugFrom: null, publishable: true,
    search: ['question', 'answer'], order: [['sort_order', 'asc'], ['created_at', 'asc']],
    fields: {
      question: { type: 'string', min: 5, max: 200, required: true, label: 'Question' },
      answer: { type: 'text', min: 10, max: 1500, required: true, label: 'Answer' },
      status: { type: 'enum', values: ['draft', 'published'], default: 'draft', label: 'Status' },
      sort_order: common.sort_order,
    },
    ui: {
      columns: ['question', 'status', 'sort_order', 'updated_at'],
      groups: [{ title: 'FAQ', fields: ['question', 'answer', 'status', 'sort_order'] }],
      widgets: { answer: 'textarea', status: 'select', sort_order: 'number' },
    },
    public: ['id', 'question', 'answer', 'sort_order'],
  },
};

/* Site settings (single JSON document, key = "site") */
const SETTINGS_FIELDS = {
  company_name: { type: 'string', max: 80, default: 'XIX BASE', label: 'Company name' },
  tagline: { type: 'string', max: 160, label: 'Tagline (footer)' },
  email: { type: 'email', label: 'Public contact email' },
  phone: { type: 'string', max: 40, label: 'Public phone' },
  address: { type: 'string', max: 200, label: 'Address' },
  cta_label: { type: 'string', max: 40, default: 'Discuss a Project', label: 'Main button text' },
  hero_title: { type: 'string', max: 120, label: 'Home hero headline' },
  hero_lead: { type: 'string', max: 300, label: 'Home hero text' },
  socials: { type: 'object', label: 'Social links', fields: {
    linkedin: { type: 'url', label: 'LinkedIn URL' }, x: { type: 'url', label: 'X URL' },
    instagram: { type: 'url', label: 'Instagram URL' }, github: { type: 'url', label: 'GitHub URL' },
  } },
  notify_emails: { type: 'emailList', maxItems: 10, label: 'Enquiry notification recipients (private)' },
};
const SETTINGS_PUBLIC = ['company_name', 'tagline', 'email', 'phone', 'address', 'cta_label', 'hero_title', 'hero_lead', 'socials'];

const ENQUIRY_STATUSES = ['new', 'in_review', 'qualified', 'proposal', 'won', 'lost', 'closed'];
const BUDGETS = ['not_sure', 'lt_1m', '1m_5m', '5m_20m', 'gt_20m', 'no_say'];
const TIMELINES = ['asap', '2_4_weeks', '1_3_months', '3_plus_months', 'exploring'];

const ENQUIRY_INPUT = {
  fullName: { type: 'string', min: 2, max: 100, required: true, label: 'Full name' },
  email: { type: 'email', required: true, label: 'Email' },
  organization: { type: 'string', max: 120, label: 'Organization' },
  phone: { type: 'string', max: 40, pattern: /^[0-9+()\-.\s]{6,40}$/, patternMsg: 'Enter a valid phone number.', label: 'Phone' },
  serviceSlug: { type: 'string', max: 120, required: true, label: 'Service' },
  projectSummary: { type: 'text', min: 20, max: 3000, required: true, label: 'Project summary' },
  budgetRange: { type: 'enum', values: BUDGETS, default: 'not_sure', label: 'Budget range' },
  desiredTimeline: { type: 'enum', values: TIMELINES, label: 'Timeline' },
  preferredContactMethod: { type: 'enum', values: ['email', 'phone', 'either'], default: 'email', label: 'Contact method' },
  privacyNoticeVersion: { type: 'string', min: 1, max: 30, required: true, label: 'Privacy notice version' },
  sourcePath: { type: 'string', max: 200, label: 'Source' },
  acknowledged: { type: 'bool', label: 'Privacy acknowledgement' },
};

module.exports = { RESOURCES, ICONS, SETTINGS_FIELDS, SETTINGS_PUBLIC, ENQUIRY_STATUSES, ENQUIRY_INPUT, BUDGETS, TIMELINES };
