/* Цветовая палитра жидкостей: яркие, хорошо различимые оттенки */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  WS.PALETTE = [
    { name: 'Красный',    light: '#FF7A82', main: '#FF4757', dark: '#D62839', text: '#FFFFFF' },
    { name: 'Голубой',    light: '#78DCFF', main: '#25C1F5', dark: '#0E92C9', text: '#FFFFFF' },
    { name: 'Жёлтый',     light: '#FFE47A', main: '#FFC824', dark: '#E3A100', text: '#4A3600' },
    { name: 'Зелёный',    light: '#7CEC9A', main: '#37D66B', dark: '#17A648', text: '#FFFFFF' },
    { name: 'Фиолетовый', light: '#CBA5FF', main: '#A366FF', dark: '#7A3DD6', text: '#FFFFFF' },
    { name: 'Оранжевый',  light: '#FFB573', main: '#FF8736', dark: '#DF6012', text: '#FFFFFF' },
    { name: 'Бирюзовый',  light: '#6AEED8', main: '#18CFB4', dark: '#0A9E88', text: '#FFFFFF' },
    { name: 'Розовый',    light: '#FF9CD6', main: '#FF5FB6', dark: '#D9358C', text: '#FFFFFF' },
    { name: 'Синий',      light: '#91A8FF', main: '#5272FF', dark: '#2F4CD6', text: '#FFFFFF' },
    { name: 'Лаймовый',   light: '#D9F57D', main: '#B4E431', dark: '#8AB814', text: '#2B3A00' },
    { name: 'Коричневый', light: '#C9966B', main: '#A5663A', dark: '#7A4724', text: '#FFFFFF' },
    { name: 'Малиновый',  light: '#FF8AA8', main: '#E8437A', dark: '#B62458', text: '#FFFFFF' }
  ];

  WS.getColor = function (index) {
    return WS.PALETTE[index % WS.PALETTE.length];
  };
})(window);
