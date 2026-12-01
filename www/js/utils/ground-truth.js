// Ground Truth: Coordenadas reales validadas visualmente
const GroundTruth = {
  'imagen_02_olas.jpg': {
    imageType: 'TABLA_COMPLEJA',
    thickness: 1,
    bestAlgorithm: 'Line Enhancer',
    bestPreset: 'COLORES',
    horizontalLines: [20, 40, 61, 81, 101, 121, 141, 161, 181, 201, 221, 241, 261, 281, 301, 321, 341, 361, 381, 401, 421, 441, 461, 481, 501, 521, 541, 561, 581, 601, 621, 641, 661, 681, 701, 721, 741, 761, 781, 801, 821, 841, 845],
    verticalLines: [5, 24, 43, 64, 85, 106]
  },
  'imagen_01_horarios.jpg': {
    imageType: 'TABLA_COMPLEJA',
    thickness: 2,
    bestAlgorithm: 'Cell Detector',
    bestPreset: 'COLORES',
    horizontalLines: [6, 37, 66, 96, 126, 156, 186, 216, 246, 276, 306, 336, 366, 396, 426, 456, 486, 516, 546, 576, 606, 636, 666, 696, 726, 755],
    verticalLines: [63, 207, 351, 494, 638, 781, 924, 1068, 1212]
  },
  '20261114_210211.jpg': {
    imageType: 'TABLA_PANTALLA_PC',
    thickness: 31,
    bestAlgorithm: 'Profile Projection',
    bestPreset: 'GRUESAS',
    horizontalLines: [120, 167, 176, 790, 816, 840, 864, 888, 912, 936, 960, 984, 1008, 1032, 1056, 1080, 1104, 1268],
    verticalLines: [4, 32, 1079, 1488, 1903, 2425, 2622, 2760, 4078]
  },
  'imagen_03_sep1.jpg': {
    imageType: 'TABLA_DENSA_FINA',
    thickness: 1,
    bestAlgorithm: 'Cell Detector',
    bestPreset: 'COLORES',
    horizontalLines: [24, 49, 74, 99, 124, 149, 174, 199, 224, 249, 274, 299, 324, 349, 374, 399, 424, 449, 474, 499, 524, 549, 574, 599, 624, 649, 674, 699, 724, 749, 774, 799, 824, 849, 874, 899, 924, 949, 974, 999, 1024, 1049, 1074, 1099, 1124, 1149, 1174, 1199, 1224, 1249, 1274, 1299, 1324, 1349, 1376],
    verticalLines: [22, 47, 70, 93, 116, 139, 162, 185, 208, 231, 254, 277, 300, 323, 346, 369, 392, 415, 438, 461, 484, 507, 530, 553, 576, 1599]
  },
  'imagen_04_sep23.jpg': {
    imageType: 'TABLA_DENSA_FINA',
    thickness: 1,
    bestAlgorithm: 'Cell Detector',
    bestPreset: 'COLORES',
    horizontalLines: [24, 48, 71, 95, 119, 143, 167, 191, 215, 239, 263, 287, 311, 335, 359, 383, 407, 431, 455, 479, 503, 527, 551, 575, 599, 623, 647, 671, 695, 719, 743, 767, 791, 815, 839, 863, 887, 911, 935, 959, 983, 1007, 1031, 1055, 1079, 1103, 1127, 1151, 1175, 1199, 1223, 1247, 1271, 1295, 1319, 1343, 1367, 1391, 1415, 1439, 1463, 1487, 1511, 1535, 1559, 1575, 1599],
    verticalLines: [12, 33, 53, 72, 91, 110, 129, 148, 167, 186, 205, 224, 243, 262, 989]
  },
  'IMG-20261112-WA0013.jpg': {
    imageType: 'TABLA_DENSA_FINA',
    thickness: 2,
    bestAlgorithm: 'Profile Projection',
    bestPreset: 'COLORES',
    horizontalLines: [24, 47, 74, 104, 218, 362, 432, 508, 614, 732],
    verticalLines: [34, 53, 138, 224, 310, 396, 482, 568, 654, 740, 826, 912, 998, 1084, 1583]
  },
  'IMG-20261112-WA0014.jpg': {
    imageType: 'TABLA_SIMPLE',
    thickness: 2,
    bestAlgorithm: 'Profile Projection',
    bestPreset: 'COLORES',
    horizontalLines: [66, 117, 240, 362, 432, 650],
    verticalLines: [25, 46, 124, 247, 370, 493, 616, 739, 862, 985, 1108, 1231, 1354, 1587]
  }
};
window.GroundTruth = GroundTruth;
