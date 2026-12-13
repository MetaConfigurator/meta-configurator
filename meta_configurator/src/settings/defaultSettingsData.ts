/**
 * The default settings data.
 */
export const SETTINGS_DATA_DEFAULT = {
  settingsVersion: '1.0.8',
  latestNewsHash: 0,
  dataFormat: 'json',
  toolbarTitle: 'MetaConfigurator',
  hideSchemaEditor: false,
  hideSettings: false,
  performance: {
    maxDocumentSizeForValidation: 1024000, // 1 MiB
    maxDocumentSizeForCursorSynchronization: 1240000, // 1 MiB
    maxDocumentSizeForSchemaInference: 40960, // 40 KiB
    maxSchemaSizeForDataSynchronization: 1024000, // 1 MiB
    minObjectPropertyCountToPreserve: 16, // when large document is trimmed, this is minimum count of object properties to be preserved
    maxShownChildrenInGuiEditor: 50,
    maxErrorsToShow: 15,
    maxErrorsToShowBulkValidation: 200,
  },
  textEditor: {
    fontSize: 14,
    tabSize: 2,
    showFormatSelector: true,
    xml: {
      attributeNamePrefix: '_',
    },
  },
  guiEditor: {
    maximumDepth: 20,
    propertySorting: 'schemaOrder',
    hideAddPropertyButton: true,
    showBorderAroundInputFields: true,
    showSchemaTitleAsHeader: true,
    useScientificNotationForLargeAndSmallNumbers: true,
    scientificNotationUpperThreshold: 1e21,
    scientificNotationLowerThreshold: 1e-7,
  },
  schemaDiagram: {
    editMode: true,
    vertical: true,
    showAttributes: true,
    showEnumValues: true,
    showNullableCheckbox: true,
    maxAttributesToShow: 30,
    maxEnumValuesToShow: 10,
    moveViewToSelectedElement: false,
    automaticZoomMaxValue: 1,
    automaticZoomMinValue: 0.5,
    mergeAllOfs: false,
  },
  documentation: {
    mergeAllOfs: true,
    enumMaxCountToShowWithoutSpoiler: 10,
    repeatMultipleOccurrencesInTableOfContents: true,
  },
  metaSchema: {
    allowBooleanSchema: false,
    allowMultipleTypes: false,
    objectTypesComfort: true,
    markMoreFieldsAsAdvanced: true,
    showAdditionalPropertiesButton: false,
    showJsonLdFields: false,
  },
  panels: {
    dataEditor: [
      {
        panelType: 'textEditor',
        mode: 'dataEditor',
        size: 50,
      },
      {
        panelType: 'guiEditor',
        mode: 'dataEditor',
        size: 50,
      },
    ],
    schemaEditor: [
      {
        panelType: 'textEditor',
        mode: 'schemaEditor',
        size: 33,
      },
      {
        panelType: 'schemaDiagram',
        mode: 'schemaEditor',
        size: 33,
      },
      {
        panelType: 'guiEditor',
        mode: 'schemaEditor',
        size: 33,
      },
    ],
    settings: [
      {
        panelType: 'textEditor',
        mode: 'settings',
        size: 50,
      },
      {
        panelType: 'guiEditor',
        mode: 'settings',
        size: 50,
      },
    ],
    hidden: ['debug', 'test'],
  },
  frontend: {
    hostname:
      import.meta.env.VITE_FRONTEND_HOSTNAME ||
      'https://metaconfigurator.github.io/meta-configurator',
  },
  backend: {
    snapshotSharingUrl: 'https://metaconfigurator.informatik.uni-stuttgart.de',
    schemaConverterUrl: 'https://metaconfigurator.informatik.uni-stuttgart.de/schema-converter',
    formatProcessingUrl: 'https://metaconfigurator.informatik.uni-stuttgart.de/format-processing',
  },
  rdf: {
    sparqlEndpointUrl: 'https://dbpedia.org/sparql',
    baseUri: 'https://example.com/',
    maximumTriplesToShow: 500,
    maximumNodesToVisualize: 100,
    groupBySubject: false,
  },
  aiIntegration: {
    model: 'alias-fast',
    max_tokens: 5000,
    temperature: 0.0,
    backend: {
      relay: 'https://metaconfigurator.informatik.uni-stuttgart.de/relay',
      endpoint: 'https://api.helmholtz-blablador.fz-juelich.de/v1/',
    },
  },
  schemaSelectionLists: [
    {
      label: 'Example Schemas',
      schemas: [
        {
          label: 'Feature Testing Schema',
          url: 'https://github.com/MetaConfigurator/meta-configurator/blob/main/documentation_user/examples/schema_selection_list/example.schema.json',
        },
        {
          label: 'Strenda Schema',
          url: 'https://github.com/MetaConfigurator/meta-configurator/blob/main/documentation_user/examples/schema_selection_list/strenda.schema.json',
        },
        {
          label: 'EnzymeML Schema',
          url: 'https://github.com/MetaConfigurator/meta-configurator/blob/main/documentation_user/examples/schema_selection_list/enzymeMl.schema.json',
        },
        {
          label: 'Autonomous Vehicle Schema',
          url: 'https://github.com/MetaConfigurator/meta-configurator/blob/main/documentation_user/examples/schema_selection_list/autonomousVehicle.schema.json',
        },
      ],
    },
    {
      label: 'preCICE Schemas',
      schemas:
        'https://github.com/MetaConfigurator/meta-configurator/blob/main/documentation_user/examples/schema_selection_list/preCICESchemas.json',
    },
  ],
  // settings of the installed extensions, by extension id (filled on install)
  extensions: {},
};
