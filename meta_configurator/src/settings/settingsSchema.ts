import type {TopLevelSchema} from '@/schema/jsonSchemaType';
import {EXTENSION_PANEL_TYPE_PATTERN} from '@/extensions/extensionPanelType';

/**
 * Schema for a panel type name. A fixed enum would reject panels registered by extensions,
 * so the given names are offered as examples (shown as an editable dropdown in the GUI editor)
 * and the pattern accepts these names as well as extension panel types.
 *
 * @param panelTypes the allowed panel type names
 */
function panelTypeNameSchema(panelTypes: string[]) {
  return {
    type: 'string' as const,
    examples: panelTypes,
    pattern: `^(${panelTypes.join('|')}|${EXTENSION_PANEL_TYPE_PATTERN})$`,
  };
}

export const SETTINGS_SCHEMA: TopLevelSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Settings',
  description: 'MetaConfigurator settings',
  type: 'object',
  required: [
    'settingsVersion',
    'latestNewsHash',
    'dataFormat',
    'toolbarTitle',
    'hideSchemaEditor',
    'hideSettings',
    'performance',
    'textEditor',
    'guiEditor',
    'schemaDiagram',
    'documentation',
    'metaSchema',
    'panels',
    'frontend',
    'backend',
    'rdf',
    'aiIntegration',
    'schemaSelectionLists',
    'extensions',
  ],
  additionalProperties: false,
  properties: {
    settingsVersion: {
      type: 'string',
      description: 'The version of the settings file.',
      default: '1.0.8',
      enum: ['1.0.0', '1.0.1', '1.0.2', '1.0.3', '1.0.4', '1.0.5', '1.0.6', '1.0.7', '1.0.8'],
      readOnly: true,
    },
    latestNewsHash: {
      type: 'integer',
      description:
        'The hash of the current news. This is used to determine if the news has changed since the last time the settings were loaded.',
      default: 0,
      readOnly: true,
    },
    dataFormat: {
      type: 'string',
      description: 'The data format to use for the configuration files.',
      default: 'json',
      enum: ['json', 'yaml'],
    },
    toolbarTitle: {
      type: 'string',
      description: 'The title of the editor, shown in the toolbar.',
      default: 'MetaConfigurator',
    },
    hideSchemaEditor: {
      type: 'boolean',
      description: 'If set to true, the complete schema editor view will be hidden.',
      default: false,
    },
    hideSettings: {
      type: 'boolean',
      description: 'If set to true, the complete settings view will be hidden.',
      default: false,
    },
    performance: {
      type: 'object',
      required: [
        'maxDocumentSizeForValidation',
        'maxDocumentSizeForCursorSynchronization',
        'maxDocumentSizeForSchemaInference',
        'maxSchemaSizeForDataSynchronization',
        'minObjectPropertyCountToPreserve',
        'maxShownChildrenInGuiEditor',
        'maxErrorsToShow',
        'maxErrorsToShowBulkValidation',
      ],
      additionalProperties: false,
      description: 'Performance related settings belong here.',
      properties: {
        maxDocumentSizeForValidation: {
          type: 'integer',
          description:
            'The maximum size of the document to validate in bytes. If the document is larger, it will not be validated.',
          default: 1000000, // 1 MB
          minimum: 1000,
        },
        maxDocumentSizeForCursorSynchronization: {
          type: 'integer',
          description:
            'The maximum size of the document to synchronize the cursor position in bytes. If the document is larger, the cursor position will not be synchronized.',
          default: 1000000, // 1 MB
          minimum: 1000,
        },
        maxDocumentSizeForSchemaInference: {
          type: 'integer',
          description:
            'The maximum size of the document to infer the schema from in bytes. If the document is larger, a smart algorithm is used to trim the document first and then infer the schema from the smaller, trimmed input document.',
          default: 250000, // 250 KB
          minimum: 1000,
        },
        maxSchemaSizeForDataSynchronization: {
          type: 'integer',
          description:
            'The maximum schema size in bytes for synchronizing schema property renames and deletions with instance data. For larger schemas, schema changes will not automatically modify instance data.',
          default: 1000000, // 1 MB
          minimum: 1000,
        },
        minObjectPropertyCountToPreserve: {
          type: 'integer',
          description:
            'When large documents are trimmed, this is the minimum count of object properties to be preserved. This is used to avoid trimming too much data from objects with many properties. The value can be increased in this setting if in your application more properties are cut than desired during the performance optimization.',
          default: 16,
          minimum: 16,
        },
        maxShownChildrenInGuiEditor: {
          type: 'integer',
          description:
            'The maximum amount of child nodes to be shown in the GUI editor per parent node. If the document has more children than this value, those will not be shown in the GUI editor, but still exist in the document and can be edited by other panels.',
          default: 50,
          minimum: 5,
        },
        maxErrorsToShow: {
          type: 'integer',
          description:
            'The maximum number of validation errors to show. If there are more errors, only the first ones will be shown. This is because for huge documents the computation of the position of errors in the document can be expensive.',
          default: 15,
          minimum: 1,
        },
        maxErrorsToShowBulkValidation: {
          type: 'integer',
          description:
            'The maximum number of validation errors to show in case of internal use of bulk validation, which is supported only for some data formats.',
          default: 200,
          minimum: 1,
        },
      },
    },
    textEditor: {
      type: 'object',
      required: ['fontSize', 'tabSize', 'showFormatSelector', 'xml'],
      additionalProperties: false,
      description: 'Settings of the code editor.',
      properties: {
        fontSize: {
          type: 'integer',
          description: 'The font size of the code editor.',
          default: 14,
          minimum: 10,
          maximum: 40,
        },
        tabSize: {
          type: 'integer',
          description: 'The tab size of the code editor.',
          default: 2,
          minimum: 1,
          maximum: 8,
        },
        showFormatSelector: {
          type: 'boolean',
          description:
            'If set to true, a dropdown for selecting the format (JSON or YAML) will be shown in the code editor.',
          default: true,
        },
        xml: {
          type: 'object',
          required: ['attributeNamePrefix'],
          additionalProperties: false,
          description: 'Settings for the XML format  in the code editor.',
          properties: {
            attributeNamePrefix: {
              type: 'string',
              description: 'The prefix for attributes in the XML format.',
              default: '_',
            },
          },
        },
      },
    },
    guiEditor: {
      type: 'object',
      required: [
        'maximumDepth',
        'propertySorting',
        'hideAddPropertyButton',
        'showBorderAroundInputFields',
        'showSchemaTitleAsHeader',
        'useScientificNotationForLargeAndSmallNumbers',
        'scientificNotationUpperThreshold',
        'scientificNotationLowerThreshold',
      ],
      additionalProperties: false,
      description: 'GUI Editor related settings belong here.',
      properties: {
        maximumDepth: {
          type: 'integer',
          description:
            'The maximum depth of the GUI editor. If the depth of the configuration object is higher, the GUI editor will not show the deeper levels, but they can be navigated by clicking on the property name',
          default: 5,
          minimum: 1,
          maximum: 20,
        },
        propertySorting: {
          type: 'string',
          description:
            "The sorting of the properties in the GUI editor. If set to 'priorityOrder', the order will be required properties first, then optional properties, then additional and pattern properties and finally deprecated properties. If set to 'dataOrder', the properties will be displayed in the order they are in the configuration object. If set to 'schemaOrder', the properties will be sorted according to the order in the schema. If set to 'alphabeticalOrder', schema properties will be sorted alphabetically by name.",
          default: 'schemaOrder',
          enum: ['priorityOrder', 'schemaOrder', 'dataOrder', 'alphabeticalOrder'],
        },
        hideAddPropertyButton: {
          type: 'boolean',
          description:
            'If set to true, the button for adding custom (not defined by the schema) properties in the GUI editor will be hidden. By default, every schema object allows any additional properties, however, showing this option in the GUI is often not desired as it would only confuse the user. If a particular schema is defined for additional properties, other than "true", then the button will not be hidden.',
          default: true,
        },
        showBorderAroundInputFields: {
          type: 'boolean',
          description:
            'If set to true, the input fields in the GUI editor will have a border around them. This can make the GUI editor more readable, but also can make it look cluttered.',
          default: true,
        },
        showSchemaTitleAsHeader: {
          type: 'boolean',
          description:
            'If set to true, the title of the schema will be shown as a header in the GUI editor.',
          default: true,
        },
        useScientificNotationForLargeAndSmallNumbers: {
          type: 'boolean',
          description:
            'If set to true, numeric values in the GUI editor will use scientific notation when they are greater than or equal to the upper threshold or smaller than or equal to the lower threshold. Scientific notation can be entered regardless of this setting.',
          default: true,
        },
        scientificNotationUpperThreshold: {
          type: 'number',
          description:
            'The absolute value at or above which numbers in the GUI editor are displayed in scientific notation when scientific notation display is enabled.',
          default: 1e21,
          exclusiveMinimum: 0,
        },
        scientificNotationLowerThreshold: {
          type: 'number',
          description:
            'The non-zero absolute value at or below which numbers in the GUI editor are displayed in scientific notation when scientific notation display is enabled.',
          default: 1e-7,
          exclusiveMinimum: 0,
        },
      },
    },
    schemaDiagram: {
      type: 'object',
      required: [
        'editMode',
        'vertical',
        'showAttributes',
        'showEnumValues',
        'showNullableCheckbox',
        'maxAttributesToShow',
        'maxEnumValuesToShow',
        'moveViewToSelectedElement',
        'automaticZoomMaxValue',
        'automaticZoomMinValue',
        'mergeAllOfs',
      ],
      additionalProperties: false,
      description: 'Settings of the schema diagram.',
      properties: {
        editMode: {
          type: 'boolean',
          description:
            'If set to true, the schema diagram will be in edit mode, allowing the user to change the schema by clicking on the elements. If set to false, the schema diagram will be in view mode, showing the schema without the possibility to change it.',
          default: true,
        },
        vertical: {
          type: 'boolean',
          description: 'If set to true, the schema diagram will be displayed vertically.',
          default: true,
        },
        showAttributes: {
          type: 'boolean',
          description:
            'If set to true, the attributes of the schema will be displayed in the schema diagram.',
          default: true,
        },
        showEnumValues: {
          type: 'boolean',
          description:
            'If set to true, the enum values of the schema will be displayed in the schema diagram.',
          default: true,
        },
        showNullableCheckbox: {
          type: 'boolean',
          description:
            'If set to true, highlighted attributes in schema diagram edit mode will show a checkbox for toggling nullable types.',
          default: true,
        },
        maxAttributesToShow: {
          type: 'integer',
          description:
            'The maximum number of attributes to show in the schema diagram. If the number of attributes is higher, they will be hidden.',
          default: 8,
          minimum: 1,
        },
        maxEnumValuesToShow: {
          type: 'integer',
          description:
            'The maximum number of enum values to show in the schema diagram. If the number of enum values is higher, they will be hidden.',
          default: 5,
          minimum: 1,
        },
        moveViewToSelectedElement: {
          type: 'boolean',
          description:
            'If set to true, the view will be moved to the selected element in the schema diagram.',
          default: true,
        },
        automaticZoomMaxValue: {
          type: 'number',
          description:
            'The maximum zoom level of the automatic zoom in the schema diagram, which happens whenever the view moves to a selected element.',
          default: 1,
        },
        automaticZoomMinValue: {
          type: 'number',
          description:
            'The minimum zoom level of the automatic zoom in the schema diagram, which happens whenever the view moves to a selected element.',
          default: 0.5,
        },
        mergeAllOfs: {
          type: 'boolean',
          description:
            'If set to true, allOf schemas will be merged in the schema diagram. This can make the diagram more readable, but sometimes also is not desired, because some information gets lost.',
          $comment:
            'Warning: has undefined behavior when merging multiple allOfs using the "$ref" keyword.',
          default: false,
        },
      },
    },
    documentation: {
      description: 'Settings of the documentation view.',
      type: 'object',
      required: [
        'mergeAllOfs',
        'enumMaxCountToShowWithoutSpoiler',
        `repeatMultipleOccurrencesInTableOfContents`,
      ],
      properties: {
        mergeAllOfs: {
          type: 'boolean',
          description:
            'If set to true, allOf schemas will be merged in the documentation view. This can make the documentation more readable, but sometimes also is not desired, because some information gets lost.',
          $comment:
            'Warning: has undefined behavior when merging multiple allOfs using the "$ref" keyword.',
          default: true,
        },
        enumMaxCountToShowWithoutSpoiler: {
          type: 'integer',
          description:
            'For an enumeration, when the number of values exceeds this maximum, instead of showing all enum values directly, they are hidden behind a spoiler and can be expanded/collapsed.',
          default: 10,
          minimum: 0,
        },
        repeatMultipleOccurrencesInTableOfContents: {
          type: 'boolean',
          description:
            'If set to true, the table of contents will show multiple occurrences of the same schema element. Some schemas refer to the same sub-schema multiple times, and this option allows the table of contents to show each occurrence separately. If set to false, only the first occurrence will be shown in the table of contents.',
          default: true,
        },
      },
      additionalProperties: false,
    },
    metaSchema: {
      type: 'object',
      required: [
        'allowBooleanSchema',
        'allowMultipleTypes',
        'objectTypesComfort',
        'markMoreFieldsAsAdvanced',
        'showAdditionalPropertiesButton',
        'showJsonLdFields',
      ],
      additionalProperties: false,
      description:
        'Meta Schema related settings belong here. They affect the functionality of the schema editor. By making the meta schema more expressive (e.g., by allowing multiple data types for a property), the schema editor will be more powerful but also more complicated.',
      properties: {
        allowBooleanSchema: {
          type: 'boolean',
          description:
            "Whether a JSON Schema definition can also be just 'true' or 'false'. Having this option enabled will increase the choices that have to be made when defining a sub-schema in the schema editor.",
          default: false,
        },
        allowMultipleTypes: {
          type: 'boolean',
          description:
            "Whether an object property can be assigned to multiple types (e.g., string and number). Having this option enabled will increase the choices that have to be made when defining the type of an object property in the schema editor, but also allows more flexibility. An alternative to defining multiple types directly is using the 'anyOf' or 'oneOf' keywords.",
          default: false,
        },
        objectTypesComfort: {
          type: 'boolean',
          description:
            'This is a comfort feature: the original JSON Meta Schema allows properties of a particular type to have example values, constant values, default values or enum values of different types. For example, a field for numbers could have a string as a default value. This meta schema option forces the same type for all these values. This enables the tool to auto-select the corresponding type in the schema editor, avoiding the need for the user to manually select the types. ',
          default: true,
          metaConfigurator: {
            advanced: true,
          },
        },
        markMoreFieldsAsAdvanced: {
          type: 'boolean',
          description:
            'If set to true, more fields (e.g., default values, const, enum, examples, string length) will be marked as advanced in the schema editor. This can make the schema editor less cluttered, but also hides some fields that might be needed. Recommended for users who are not familiar with JSON Schema.',
          default: true,
        },
        showAdditionalPropertiesButton: {
          type: 'boolean',
          description:
            'Most schemas allow additional properties (e.g., adding properties to the data, which are not defined in the schema). To support this in the schema editor, it would always provide an "Add Property" button to allow adding properties unknown to the schema. In practice, this option is not used much, but it can confuse the user. For example, they might try adding new fields for their schema by using this button, although that does not have any effect on the schema.',
          default: false,
        },
        showJsonLdFields: {
          type: 'boolean',
          description: 'If set to true, the fields for JSON-LD will be shown in the schema editor.',
          default: false,
        },
      },
    },
    panels: {
      required: ['dataEditor', 'schemaEditor', 'settings', 'hidden'],
      title: 'Panels',
      type: 'object',
      additionalProperties: false,
      description:
        'In this setting the view can be customized: which panels to show in the different modes.',
      properties: {
        dataEditor: {
          $ref: '#/$defs/panels',
        },
        schemaEditor: {
          $ref: '#/$defs/panels',
        },
        settings: {
          allOf: [
            {
              $ref: '#/$defs/panels',
            },
            {
              readOnly: true,
            },
          ],
        },
        hidden: {
          type: 'array',
          title: 'Hide Panels',
          description:
            'Panels that should be hidden in the editor and not shown to the user. By default, this section contains debugging and experimental panels.',
          items: panelTypeNameSchema([
            'aiPrompts',
            'debug',
            'test',
            'schemaDiagram',
            'guiEditor',
            'textEditor',
            'tableView',
            'documentation',
          ]),
        },
      },
    },
    frontend: {
      type: 'object',
      required: ['hostname'],
      additionalProperties: false,
      description: 'Settings for the frontend.',
      properties: {
        hostname: {
          type: 'string',
          description: 'The hostname of the frontend server.',
          default:
            process.env.FRONTEND_HOSTNAME || 'https://metaconfigurator.github.io/meta-configurator',
          format: 'uri',
        },
      },
    },
    backend: {
      type: 'object',
      required: ['snapshotSharingUrl', 'schemaConverterUrl', 'formatProcessingUrl'],
      additionalProperties: false,
      description:
        'URLs of the MetaConfigurator backend services. Each service has its own full URL so ' +
        'they can be hosted independently. (The AI relay is configured separately under AI Integration.)',
      properties: {
        snapshotSharingUrl: {
          type: 'string',
          description:
            'Base URL of the snapshot-sharing service, used for sharing projects and snapshots.',
          default: 'https://metaconfigurator.informatik.uni-stuttgart.de',
          format: 'uri',
        },
        schemaConverterUrl: {
          type: 'string',
          description:
            'URL of the Schema Conversion Orchestrator service, used by "Import/Export Schema" to ' +
            'convert between JSON Schema and formats like XSD, SHACL, LinkML and MdModels.',
          default: 'https://metaconfigurator.informatik.uni-stuttgart.de/schema-converter',
          format: 'uri',
        },
        formatProcessingUrl: {
          type: 'string',
          description:
            'URL of the format processing service, used by "Open Data" to parse additional input ' +
            'formats such as XML, TOML, INI, Turtle, CSV/TSV, STAR/CIF and source code files.',
          default: 'https://metaconfigurator.informatik.uni-stuttgart.de/format-processing',
          format: 'uri',
        },
      },
    },
    rdf: {
      type: 'object',
      required: [
        'sparqlEndpointUrl',
        'baseUri',
        'groupBySubject',
        'maximumTriplesToShow',
        'maximumNodesToVisualize',
      ],
      additionalProperties: false,
      description: 'Settings for RDF data.',
      properties: {
        sparqlEndpointUrl: {
          type: 'string',
          description: 'The SPARQL endpoint to use for querying RDF data.',
          default: 'https://dbpedia.org/sparql',
          format: 'uri',
        },
        baseUri: {
          type: 'string',
          description: 'The base URI to use for resolving relative IRIs in RDF data.',
          default: 'http://example.com/',
          format: 'uri',
        },
        groupBySubject: {
          type: 'boolean',
          description:
            'Group RDF triples by subject in the RDF viewer. If set to true, triples will be grouped by their subject, which can make it easier to explore the data. If set to false, triples will be shown in a flat list.',
          default: false,
        },
        maximumTriplesToShow: {
          type: 'integer',
          description:
            'The maximum number of RDF triples to show in the RDF viewer. If the number of triples exceeds this value, only a subset will be shown to avoid performance issues.',
          default: 500,
        },
        maximumNodesToVisualize: {
          type: 'integer',
          description:
            'The maximum number of nodes to visualize in the RDF graph. If the number of nodes exceeds this value, a warning will be shown to the user before rendering the graph, as rendering may be slow for large graphs.',
          default: 50,
        },
      },
    },
    aiIntegration: {
      type: 'object',
      required: ['model', 'backend'],
      additionalProperties: {
        title: 'Custom Model Parameter',
        oneOf: [{type: 'string'}, {type: 'number'}, {type: 'boolean'}],
      },
      description: 'Settings for the AI integration.',
      properties: {
        model: {
          type: 'string',
          description: 'The model to use for the AI API.',
          default: 'gpt-4o-mini',
          examples: [
            // OpenAI
            'gpt-4o-mini',
            'gpt-4o',
            'gpt-4o-pro',
            'gpt-4.1',
            'gpt-3.5-turbo',
            // Perplexity (Sonar)
            'sonar',
            'sonar-pro',
            // OpenRouter (provider/model format)
            'openai/gpt-3.5-turbo',
            'openai/gpt-4o-mini',
            'anthropic/claude-3.5-sonnet',
            'anthropic/claude-sonnet-4.5',
            'mistral/mistral-7b-instruct',
            'deepseek/deepseek-v3.2-exp',
            'x-ai/grok-4-fast',
            'x-ai/grok-4-fast:free',
            // Helmholtz Blablador (via Uni Stuttgart Relay preset)
            'alias-code',
            'alias-fast',
            'alias-large',
          ],
        },
        temperature: {
          type: 'number',
          description: 'The sampling temperature for the AI API.',
          default: 0.0,
          minimum: 0.0,
          maximum: 1.0,
        },
        backend: {
          description:
            'How MetaConfigurator connects to the AI API. ' +
            'Use "CORS Compatible Endpoint" if your provider supports direct browser access (only a few do). ' +
            'Use "HTTPS Relay" when MetaConfigurator is served over HTTPS, which is the case for the stable and experimental releases. ' +
            'Use "HTTP Relay" only when running MetaConfigurator locally over HTTP. ' +
            'Browsers will block requests that mix HTTPS and HTTP due to mixed-content restrictions.',
          oneOf: [
            {
              title: 'CORS Compatible Endpoint',
              type: 'object',
              description:
                'The browser connects directly to the AI API. ' +
                'Only a handful of public APIs (OpenAI, Perplexity) allow this kind of cross-origin browser request. ' +
                'Most providers (OpenRouter, Groq, Mistral, etc.) will reject browser requests with a CORS error, so you would need a relay for those.',
              required: ['endpoint'],
              additionalProperties: false,
              properties: {
                endpoint: {
                  type: 'string',
                  title: 'Endpoint URL',
                  description:
                    'The base URL of the AI provider. Needs to follow the OpenAI API format.',
                  default: 'https://api.openai.com/v1/',
                  examples: [
                    // Known CORS-compatible endpoints
                    'https://api.openai.com/v1/',
                    'https://api.perplexity.ai/',
                    // Custom self-hosted CORS proxy
                    'https://my-cors-proxy.example.com/v1/',
                  ],
                },
              },
            },
            {
              title: 'Uni Stuttgart Relay',
              type: 'object',
              description:
                'Pre-configured relay hosted at the University of Stuttgart. ' +
                'Routes requests through the Helmholtz Blablador endpoint. ' +
                'Set the top-level "model" field to one of: alias-code, alias-fast, alias-large.',
              required: ['relay', 'endpoint'],
              additionalProperties: false,
              properties: {
                relay: {
                  type: 'string',
                  title: 'Relay URL',
                  description: 'The public address of the Uni Stuttgart relay.',
                  default: 'https://metaconfigurator.informatik.uni-stuttgart.de/relay',
                  const: 'https://metaconfigurator.informatik.uni-stuttgart.de/relay',
                },
                endpoint: {
                  type: 'string',
                  title: 'Upstream Endpoint URL',
                  description:
                    'The AI provider endpoint that the relay forwards requests to. Fixed to Helmholtz Blablador for this preset.',
                  default: 'https://api.helmholtz-blablador.fz-juelich.de/v1/',
                  const: 'https://api.helmholtz-blablador.fz-juelich.de/v1/',
                },
              },
            },
            {
              title: 'HTTPS Relay',
              type: 'object',
              description:
                'Requests go through a self-hosted HTTPS relay instead of directly to the provider. ' +
                'Use this when MetaConfigurator is served over HTTPS, which is the case for the stable and experimental public releases. ' +
                'The relay keeps the provider API key on the server, so you do not need to enter it in the browser. ' +
                'Note that you cannot point this at an HTTP relay from an HTTPS page, as browsers will block mixed-content requests.',
              required: ['relay', 'endpoint'],
              additionalProperties: false,
              properties: {
                relay: {
                  type: 'string',
                  title: 'Relay URL (HTTPS)',
                  description:
                    'Address of your self-hosted MetaConfigurator relay. Has to start with https://.',
                  pattern: '^https://',
                  examples: ['https://your-relay.example.com', 'https://relay.myorg.com'],
                  not: {
                    const: 'https://metaconfigurator.informatik.uni-stuttgart.de/relay',
                  },
                },
                endpoint: {
                  type: 'string',
                  title: 'Upstream Endpoint URL',
                  description:
                    'The AI provider endpoint that the relay will forward requests to. Needs to follow the OpenAI API format.',
                  default: 'https://api.openai.com/v1/',
                  examples: [
                    // OpenAI
                    'https://api.openai.com/v1/',
                    // Perplexity
                    'https://api.perplexity.ai/',
                    // OpenRouter — aggregator with 200+ models
                    'https://openrouter.ai/api/v1/',
                    // xAI (Grok)
                    'https://api.x.ai/v1/',
                    // Mistral AI
                    'https://api.mistral.ai/v1/',
                    // Groq
                    'https://api.groq.com/openai/v1/',
                    // DeepSeek
                    'https://api.deepseek.com/v1/',
                    // Together AI
                    'https://api.together.xyz/v1/',
                    // Fireworks AI
                    'https://api.fireworks.ai/inference/v1/',
                    // Cohere (OpenAI-compatible)
                    'https://api.cohere.com/compatibility/v1/',
                    // Google Gemini (OpenAI-compatible)
                    'https://generativelanguage.googleapis.com/v1beta/openai/',
                    // Academic / institutional deployments
                    'https://chat-ai.academiccloud.de/v1/',
                    'https://api.helmholtz-blablador.fz-juelich.de/v1/',
                    // Custom self-hosted proxy
                    'https://my-llm-proxy.example.com/v1/',
                  ],
                },
              },
            },
            {
              title: 'HTTP Relay',
              type: 'object',
              description:
                'Same as the HTTPS Relay, but over plain HTTP. ' +
                'This only makes sense when running MetaConfigurator locally over HTTP, for example during development. ' +
                'It will not work when accessed from an HTTPS page, because browsers block mixed-content requests in that case.',
              required: ['relay', 'endpoint'],
              additionalProperties: false,
              properties: {
                relay: {
                  type: 'string',
                  title: 'Relay URL (HTTP)',
                  description:
                    'Address of your self-hosted MetaConfigurator relay. Has to start with http://.',
                  pattern: '^http://',
                  examples: ['http://localhost:8080', 'http://localhost:18081'],
                },
                endpoint: {
                  type: 'string',
                  title: 'Upstream Endpoint URL',
                  description:
                    'The AI provider endpoint that the relay will forward requests to. Needs to follow the OpenAI API format.',
                  default: 'https://api.openai.com/v1/',
                  examples: [
                    // OpenAI
                    'https://api.openai.com/v1/',
                    // Perplexity
                    'https://api.perplexity.ai/',
                    // OpenRouter — aggregator with 200+ models
                    'https://openrouter.ai/api/v1/',
                    // xAI (Grok)
                    'https://api.x.ai/v1/',
                    // Mistral AI
                    'https://api.mistral.ai/v1/',
                    // Groq
                    'https://api.groq.com/openai/v1/',
                    // DeepSeek
                    'https://api.deepseek.com/v1/',
                    // Together AI
                    'https://api.together.xyz/v1/',
                    // Fireworks AI
                    'https://api.fireworks.ai/inference/v1/',
                    // Cohere (OpenAI-compatible)
                    'https://api.cohere.com/compatibility/v1/',
                    // Google Gemini (OpenAI-compatible)
                    'https://generativelanguage.googleapis.com/v1beta/openai/',
                    // Academic / institutional deployments
                    'https://chat-ai.academiccloud.de/v1/',
                    'https://api.helmholtz-blablador.fz-juelich.de/v1/',
                    // Custom self-hosted proxy
                    'https://my-llm-proxy.example.com/v1/',
                  ],
                },
              },
            },
          ],
        },
      },
    },
    schemaSelectionLists: {
      type: 'array',
      title: 'Schema Selection Lists',
      description: 'The schema selection lists to show to the user.',
      items: {
        type: 'object',
        required: ['label', 'schemas'],
        additionalProperties: false,
        title: 'Schema Selection List',
        description: 'A list of schemas to select from.',
        properties: {
          label: {
            type: 'string',
            title: 'Label',
            description: 'The label of the schema list to be shown in the schema selection dialog.',
          },
          schemas: {
            type: ['string', 'array'],
            description:
              'List of schemas to select from. Each schema has a title and a URL to load it from. Either provide a URL to a JSON file containing an array of such schema entries, or provide the array directly.',
            oneOf: [
              {
                type: 'string',
                title: 'URL to Schema Selection List',
                description: 'A URL to a JSON file containing an array of schema entries.',
                format: 'uri',
              },
              {
                type: 'array',
                title: 'Schema Entries',
                description: 'An array of schema entries.',
                items: {
                  type: 'object',
                  required: ['label', 'url'],
                  additionalProperties: false,
                  title: 'Schema Entry',
                  description: 'A schema entry with a title and a URL to load it from.',
                  properties: {
                    label: {
                      type: 'string',
                      title: 'Label',
                      description: 'The label/ title of the schema.',
                    },
                    url: {
                      type: 'string',
                      title: 'URL',
                      description: 'The URL to load the schema from.',
                      format: 'uri',
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
    extensions: {
      type: 'object',
      title: 'Extensions',
      description:
        'Settings of the installed extensions, by extension id. The settings of each extension are defined in its manifest.',
      default: {},
      additionalProperties: {
        type: 'object',
        additionalProperties: {
          type: ['boolean', 'number', 'string'],
        },
      },
    },
  },
  $defs: {
    panels: {
      type: 'array',
      title: 'Panels',
      description: 'Which panels to show in the editor and their order.',
      items: {
        type: 'object',
        required: ['panelType', 'mode', 'size'],
        additionalProperties: false,
        title: 'Panel',
        description: 'Panel type and tool mode.',
        properties: {
          panelType: {
            ...panelTypeNameSchema([
              'guiEditor',
              'textEditor',
              'schemaDiagram',
              'aiPrompts',
              'tableView',
              'documentation',
            ]),
            title: 'Panel Type',
            description: 'Type of panel to display.',
          },
          mode: {
            type: 'string',
            title: 'Mode',
            description: 'The mode determines which kind of data and schema the panel uses.',
            enum: ['schemaEditor', 'dataEditor', 'settings'],
          },
          size: {
            type: 'number',
            title: 'Size',
            description: 'The size of the panel in percent of the total width of the editor.',
            minimum: 10,
          },
        },
        if: {
          properties: {
            panelType: {
              const: 'schemaDiagram',
            },
          },
        },
        then: {
          properties: {
            mode: {
              const: 'schemaEditor',
            },
          },
        },
      },
    },
  },
};
