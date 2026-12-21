// ==UserScript==
// @name          [Pokeclicker] Time & Weather Changer
// @namespace     Pokeclicker Scripts
// @author        KarmaAlex (Credit: Ephenia, Optimatum)
// @description   Adds selectors to change the in-game time and weather, and freezes the selected weather
// @copyright     https://github.com/Ephenia
// @license       GPL-3.0 License
// @version       1.5.1

// @homepageURL   https://github.com/Ephenia/Pokeclicker-Scripts/
// @supportURL    https://github.com/Ephenia/Pokeclicker-Scripts/issues

// @match         https://www.pokeclicker.com/
// @icon          https://www.google.com/s2/favicons?domain=pokeclicker.com
// @grant         unsafeWindow
// @run-at        document-idle
// ==/UserScript==

var weatherChangerWeather;
var timeChangerOffset;

function initWeatherChange() {
    // Load selected weather
    weatherChangerWeather = parseInt(localStorage.getItem('weatherChangerWeather'));
    if (isNaN(weatherChangerWeather)) {
        weatherChangerWeather = -1;
    }
    timeChangerOffset = parseFloat(localStorage.getItem('timeChangerOffset')) || 0;

    const controls = document.createElement('div');
    controls.id = 'time-weather-changer-controls';

    const timeSelect = document.createElement('select');
    timeSelect.innerHTML = '<option value="-1">Default Time</option>\n' + Array.from({ length: 24 }, (_, hour) => `<option value="${hour}">${String(hour).padStart(2, '0')}:00</option>`).join('\n');
    timeSelect.id = 'change-time-select';
    timeSelect.value = timeChangerOffset === 0 ? '-1' : new Date(Date.now() + timeChangerOffset).getHours();

    // Make selectbox
    const weatherSelect = document.createElement('select');
    weatherSelect.innerHTML = '<option value="-1">Default Weather</option>\n' + GameHelper.enumSelectOption(WeatherType).map((w) => `<option value="${w.value}">${w.name}</option>`).join('\n');
    weatherSelect.id = 'change-weather-select';
    weatherSelect.value = weatherChangerWeather;

    const timeLabel = document.createElement('label');
    timeLabel.htmlFor = 'change-time-select';
    timeLabel.textContent = 'Heure';

    const weatherLabel = document.createElement('label');
    weatherLabel.htmlFor = 'change-weather-select';
    weatherLabel.textContent = 'Météo';

    controls.append(timeLabel, timeSelect, weatherLabel, weatherSelect);

    const townMap = document.querySelector('#townMap');
    const dayCycleButton = townMap?.querySelector('button[data-bind*="DayCycle.color"]');
    if (dayCycleButton) {
        dayCycleButton.before(controls);
    } else if (townMap) {
        townMap.prepend(controls);
    } else {
        return;
    }

    timeSelect.addEventListener('change', (event) => { changeTime(event); });
    weatherSelect.addEventListener('change', (event) => { changeWeather(event); });
    addGlobalStyle(`
        #time-weather-changer-controls {
            position: absolute;
            right: 100px;
            top: 10px;
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            max-width: calc(100vw - 20px);
            padding: 4px 6px;
            border-radius: 4px;
            background: rgba(0, 0, 0, 0.65);
            z-index: 1000;
        }
        #time-weather-changer-controls label {
            color: #fff;
            font-size: 13px;
            font-weight: bold;
        }
        #time-weather-changer-controls select {
            width: auto;
            height: 28px;
            padding: 2px 4px;
            font-size: 13px;
        }
    `);

    overrideGenerateWeather();
    overrideGameHelperTime();
    updateGameTime();
}

function changeWeather(event) {
    weatherChangerWeather = +event.target.value;
    Weather.generateWeather(GameHelper.currentTime());
    localStorage.setItem('weatherChangerWeather', weatherChangerWeather);
}

function changeTime(event) {
    const hour = +event.target.value;
    if (hour === -1) {
        timeChangerOffset = 0;
        localStorage.removeItem('timeChangerOffset');
    } else {
        const now = new Date();
        const target = new Date(now);
        target.setHours(hour, 0, 0, 0);
        timeChangerOffset = target.getTime() - now.getTime();
        localStorage.setItem('timeChangerOffset', timeChangerOffset);
    }
    updateGameTime();
}

function overrideGenerateWeather() {
    const oldGenerateWeather = Weather.generateWeather;
    Weather.generateWeather = function(...args) {
        if (weatherChangerWeather >= 0) {
            Weather.regionalWeather.forEach((weather) => weather(weatherChangerWeather));
        } else if (timeChangerOffset !== 0) {
            return oldGenerateWeather.call(this, GameHelper.currentTime());
        } else {
            return oldGenerateWeather.apply(this, args);
        }
    };
}

function overrideGameHelperTime() {
    GameHelper.tick = function() {
        GameHelper.counter = 0;
        GameHelper.currentTime(new Date(Date.now() + timeChangerOffset));
        GameHelper.updateDay();
    };
    GameHelper.updateDay = function() {
        const today = new Date(Date.now() + timeChangerOffset);
        today.setHours(0, 0, 0, 0);
        if (today.getTime() !== GameHelper.today().getTime()) {
            GameHelper.today(today);
        }
    };
}

function updateGameTime() {
    GameHelper.tick();
    Weather.generateWeather(GameHelper.currentTime());
}

function addGlobalStyle(css) {
    var head, style;
    head = document.getElementsByTagName('head')[0];
    if (!head) { return; }
    style = document.createElement('style');
    style.type = 'text/css';
    style.innerHTML = css;
    head.appendChild(style);
}

function loadEpheniaScript(scriptName, initFunction, priorityFunction) {
    function reportScriptError(scriptName, error) {
        console.error(`Error while initializing '${scriptName}' userscript:\n${error}`);
        Notifier.notify({
            type: NotificationConstants.NotificationOption.warning,
            title: scriptName,
            message: `The '${scriptName}' userscript crashed while loading. Check for updates or disable the script, then restart the game.\n\nReport script issues to the script developer, not to the Pokéclicker team.`,
            timeout: GameConstants.DAY,
        });
    }
    const windowObject = !App.isUsingClient ? unsafeWindow : window;
    // Inject handlers if they don't exist yet
    if (windowObject.epheniaScriptInitializers === undefined) {
        windowObject.epheniaScriptInitializers = {};
        const oldInit = Preload.hideSplashScreen;
        var hasInitialized = false;

        // Initializes scripts once enough of the game has loaded
        Preload.hideSplashScreen = function (...args) {
            var result = oldInit.apply(this, args);
            if (App.game && !hasInitialized) {
                // Initialize all attached userscripts
                Object.entries(windowObject.epheniaScriptInitializers).forEach(([scriptName, initFunction]) => {
                    try {
                        initFunction();
                    } catch (e) {
                        reportScriptError(scriptName, e);
                    }
                });
                hasInitialized = true;
            }
            return result;
        }
    }

    // Prevent issues with duplicate script names
    if (windowObject.epheniaScriptInitializers[scriptName] !== undefined) {
        console.warn(`Duplicate '${scriptName}' userscripts found!`);
        Notifier.notify({
            type: NotificationConstants.NotificationOption.warning,
            title: scriptName,
            message: `Duplicate '${scriptName}' userscripts detected. This could cause unpredictable behavior and is not recommended.`,
            timeout: GameConstants.DAY,
        });
        let number = 2;
        while (windowObject.epheniaScriptInitializers[`${scriptName} ${number}`] !== undefined) {
            number++;
        }
        scriptName = `${scriptName} ${number}`;
    }
    // Add initializer for this particular script
    windowObject.epheniaScriptInitializers[scriptName] = initFunction;
    // Run any functions that need to execute before the game starts
    if (priorityFunction) {
        $(document).ready(() => {
            try {
                priorityFunction();
            } catch (e) {
                reportScriptError(scriptName, e);
                // Remove main initialization function  
                windowObject.epheniaScriptInitializers[scriptName] = () => null;
            }
        });
    }
}

if (!App.isUsingClient || localStorage.getItem('simpleweatherchanger') === 'true') {
    loadEpheniaScript('simpleweatherchanger', initWeatherChange);
}
