// ==UserScript==
// @name          [Pokeclicker] Time & Weather Changer
// @namespace     Pokeclicker Scripts
// @author        KarmaAlex (Credit: Ephenia, Optimatum)
// @description   Adds selectors to change the in-game time and weather, and freezes the selected weather
// @copyright     https://github.com/Ephenia
// @license       GPL-3.0 License
// @version       1.5.3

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
    controls.className = 'p-2';

    const formRow = document.createElement('div');
    formRow.className = 'form-row';

    const timeColumn = document.createElement('div');
    timeColumn.className = 'col-6';

    const timeLabel = document.createElement('label');
    timeLabel.className = 'sr-only';
    timeLabel.htmlFor = 'change-time-select';
    timeLabel.textContent = 'Time';

    const timeSelect = document.createElement('select');
    timeSelect.className = 'form-control form-control-sm';
    timeSelect.title = 'Time';
    timeSelect.innerHTML = '<option value="-1">Default Time</option>\n' + Array.from({ length: 24 }, (_, hour) => `<option value="${hour}">${String(hour).padStart(2, '0')}:00</option>`).join('\n');
    timeSelect.id = 'change-time-select';
    timeSelect.value = timeChangerOffset === 0 ? '-1' : new Date(Date.now() + timeChangerOffset).getHours();

    timeColumn.append(timeLabel, timeSelect);

    const weatherColumn = document.createElement('div');
    weatherColumn.className = 'col-6';

    const weatherLabel = document.createElement('label');
    weatherLabel.className = 'sr-only';
    weatherLabel.htmlFor = 'change-weather-select';
    weatherLabel.textContent = 'Weather';

    // Make selectbox
    const weatherSelect = document.createElement('select');
    weatherSelect.className = 'form-control form-control-sm';
    weatherSelect.title = 'Weather';
    weatherSelect.innerHTML = '<option value="-1">Default Weather</option>\n' + GameHelper.enumSelectOption(WeatherType).map((w) => `<option value="${w.value}">${w.name}</option>`).join('\n');
    weatherSelect.id = 'change-weather-select';
    weatherSelect.value = weatherChangerWeather;

    weatherColumn.append(weatherLabel, weatherSelect);
    formRow.append(timeColumn, weatherColumn);
    controls.append(formRow);

    const mapBody = document.querySelector('#townMap #mapBody');
    if (!mapBody) {
        return;
    }
    mapBody.prepend(controls);

    timeSelect.addEventListener('change', (event) => { changeTime(event); });
    weatherSelect.addEventListener('change', (event) => { changeWeather(event); });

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

function loadEpheniaScript(scriptName, initFunction, priorityFunction) {
    function reportScriptError(scriptName, error) {
        console.error(`Error while initializing '${scriptName}' userscript:\n${error}`);
        Notifier.notify({
            type: NotificationConstants.NotificationOption.warning,
            title: scriptName,
            message: `The '${scriptName}' userscript crashed while loading. Check for updates or disable the script, then restart the game.\n\nReport script issues to the script developer, not to the Pokeclicker team.`,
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
